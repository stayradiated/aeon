import { error, fail, redirect } from '@sveltejs/kit'

import type { EmailVerificationId, UserId } from '#lib/ids.js'
import type { Actions, PageServerLoad } from './$types.js'

import {
  createSession,
  generateSessionToken,
  setSessionTokenCookie,
} from '#lib/server/auth.js'

import { getDb } from '#lib/server/db/get-db.js'
import { ANY_ID } from '#lib/server/db/where.js'

import { attemptEmailVerification } from '#lib/server/db/email-verification/attempt-email-verification.js'
import { getEmailVerification } from '#lib/server/db/email-verification/get-email-verification.js'
import { getUser } from '#lib/server/db/user/get-user.js'
import { insertUser } from '#lib/server/db/user/insert-user.js'

import { sanitizeCrockfordToken } from '#lib/server/crypto/crockford-token.js'
import { cryptoHash } from '#lib/server/crypto/hash.js'
import { VERIFICATION_CODE_TTL_MINUTES } from '#lib/server/email/verification-code-ttl.js'

import { genId } from '#lib/utils/gen-id.js'
import { pluralize } from '#lib/utils/pluralize.js'

type VerificationStatus = 'active' | 'expired' | 'locked'

const getVerificationStatus = (
  emailVerification: {
    expiresAt: number
    retryCount: number
  },
  now: number,
): VerificationStatus => {
  if (emailVerification.expiresAt <= now) {
    return 'expired'
  }
  if (emailVerification.retryCount <= 0) {
    return 'locked'
  }
  return 'active'
}

const load = (async (event) => {
  const { params } = event

  const emailVerificationId = params.emailVerificationId as EmailVerificationId

  const db = getDb()

  const emailVerification = await getEmailVerification({
    db,
    where: { emailVerificationId },
  })
  if (emailVerification instanceof Error) {
    return error(500, 'Failed to get email verification')
  }
  if (!emailVerification) {
    return error(404, 'Email verification not found')
  }

  const now = Date.now()

  return {
    emailVerificationId,
    email: emailVerification.email,
    status: getVerificationStatus(emailVerification, now),
    expiresInMinutes: Math.max(
      1,
      Math.ceil((emailVerification.expiresAt - now) / 60_000),
    ),
    ttlMinutes: VERIFICATION_CODE_TTL_MINUTES,
  }
}) satisfies PageServerLoad

const actions = {
  verify: async (event) => {
    const { request, params } = event

    const formData = await request.formData()
    const token = formData.get('token')

    if (typeof token !== 'string' || token.trim().length === 0) {
      return fail(400, { error: 'Please enter the code from your email.' })
    }

    const db = getDb()

    const emailVerificationId =
      params.emailVerificationId as EmailVerificationId
    const now = Date.now()
    const emailVerification = await attemptEmailVerification({
      db,
      where: { emailVerificationId },
      now,
    })
    if (emailVerification instanceof Error) {
      // The update matches nothing when the verification is missing, expired
      // or out of attempts — look it up again to find out which.
      const current = await getEmailVerification({
        db,
        where: { emailVerificationId },
      })
      if (current instanceof Error) {
        return error(500, current)
      }
      if (!current) {
        return error(404, 'Email verification not found')
      }
      const status = getVerificationStatus(current, now)
      if (status === 'active') {
        return error(500, emailVerification)
      }
      return fail(400, { status })
    }

    const isCorrectToken = await cryptoHash.verify(
      emailVerification.tokenHash,
      sanitizeCrockfordToken(token),
    )
    if (!isCorrectToken) {
      const remaining = emailVerification.retryCount
      if (remaining <= 0) {
        return fail(400, { status: 'locked' as const })
      }
      return fail(400, {
        error: `That code isn't right. You have ${pluralize(remaining, 'try', 'tries')} left.`,
      })
    }

    const existingUser = await getUser({
      db,
      where: { userId: ANY_ID, email: emailVerification.email },
    })
    if (existingUser instanceof Error) {
      return error(500, existingUser)
    }

    let userId: UserId
    if (existingUser) {
      userId = existingUser.id
    } else {
      const user = await insertUser({
        db,
        set: {
          id: genId(),
          email: emailVerification.email,
          stravaClientId: null,
          stravaClientSecret: null,
          stravaSession: null,
          slackToken: null,
          apiTokenHash: null,
        },
      })
      if (user instanceof Error) {
        return error(500, user)
      }
      userId = user.id
    }

    const sessionToken = generateSessionToken()
    const session = await createSession(db, sessionToken, userId)
    setSessionTokenCookie(event, sessionToken, session.expiresAt)
    return redirect(302, '/')
  },
} satisfies Actions

export { actions, load }
