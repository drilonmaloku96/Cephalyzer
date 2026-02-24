import { createClient } from '@supabase/supabase-js'
import { AUTH_CONSTANTS, ERROR_MESSAGES } from './constants'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

/**
 * Error types for better error handling
 */
export const AuthErrorType = {
  NETWORK_ERROR: 'NETWORK_ERROR',
  AUTH_ERROR: 'AUTH_ERROR',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
} as const

export type AuthErrorType = typeof AuthErrorType[keyof typeof AuthErrorType]

/**
 * Custom auth error class with type differentiation
 */
export class AuthError extends Error {
  type: AuthErrorType
  originalError?: unknown

  constructor(message: string, type: AuthErrorType, originalError?: unknown) {
    super(message)
    this.name = 'AuthError'
    this.type = type
    this.originalError = originalError
  }
}

/**
 * Categorize error based on error properties
 */
function categorizeError(error: unknown): AuthErrorType {
  if (!error) return AuthErrorType.UNKNOWN_ERROR

  const errorMessage = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()

  // Check for network errors
  if (
    errorMessage.includes('network') ||
    errorMessage.includes('fetch') ||
    errorMessage.includes('connection') ||
    errorMessage.includes('offline')
  ) {
    return AuthErrorType.NETWORK_ERROR
  }

  // Check for timeout
  if (errorMessage.includes('timeout') || errorMessage.includes('timed out')) {
    return AuthErrorType.TIMEOUT_ERROR
  }

  // Check for auth-specific errors
  if (
    errorMessage.includes('unauthorized') ||
    errorMessage.includes('invalid') ||
    errorMessage.includes('credentials') ||
    errorMessage.includes('token')
  ) {
    return AuthErrorType.AUTH_ERROR
  }

  return AuthErrorType.UNKNOWN_ERROR
}

/**
 * Sleep utility for retry delays
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * Wrap async operation with timeout
 */
async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  operation: string
): Promise<T> {
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => {
      reject(new AuthError(
        `${operation} timed out after ${timeoutMs}ms`,
        AuthErrorType.TIMEOUT_ERROR
      ))
    }, timeoutMs)
  })

  return Promise.race([promise, timeoutPromise])
}

/**
 * Retry operation with exponential backoff
 */
async function withRetry<T>(
  operation: () => Promise<T>,
  operationName: string,
  maxAttempts: number = AUTH_CONSTANTS.RETRY_ATTEMPTS
): Promise<T> {
  let lastError: unknown

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      console.log(`🔄 Attempt ${attempt}/${maxAttempts} for ${operationName}`)
      return await operation()
    } catch (error) {
      lastError = error
      const errorType = categorizeError(error)

      // Don't retry auth errors (invalid credentials, etc.)
      if (errorType === AuthErrorType.AUTH_ERROR) {
        console.error(`❌ Auth error on ${operationName}, not retrying:`, error)
        throw new AuthError(
          ERROR_MESSAGES.AUTH_FAILED,
          errorType,
          error
        )
      }

      // Last attempt, throw error
      if (attempt === maxAttempts) {
        console.error(`❌ All ${maxAttempts} attempts failed for ${operationName}:`, error)
        break
      }

      // Calculate delay with exponential backoff
      const delay = AUTH_CONSTANTS.RETRY_DELAY_MS * Math.pow(2, attempt - 1)
      console.warn(`⚠️ ${operationName} failed (attempt ${attempt}/${maxAttempts}), retrying in ${delay}ms...`)
      await sleep(delay)
    }
  }

  // All retries exhausted
  const errorType = categorizeError(lastError)
  const errorMessage = errorType === AuthErrorType.NETWORK_ERROR
    ? ERROR_MESSAGES.NETWORK_ERROR
    : ERROR_MESSAGES.AUTH_FAILED

  throw new AuthError(errorMessage, errorType, lastError)
}

/**
 * Sign in with Google OAuth
 * Includes retry logic for network failures and timeout handling
 *
 * @throws {AuthError} - Throws with specific error type for differentiation
 */
export async function signInWithGoogle(): Promise<void> {
  try {
    await withRetry(
      async () => {
        return await withTimeout(
          supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
              redirectTo: `${window.location.origin}/app`,
            },
          }),
          AUTH_CONSTANTS.TIMEOUT_MS,
          'Google OAuth sign-in'
        )
      },
      'signInWithGoogle'
    )
  } catch (error) {
    if (error instanceof AuthError) {
      throw error
    }

    const errorType = categorizeError(error)
    throw new AuthError(
      error instanceof Error ? error.message : ERROR_MESSAGES.AUTH_FAILED,
      errorType,
      error
    )
  }
}

/**
 * Sign out current user
 * Includes retry logic for network failures
 *
 * @throws {AuthError} - Throws with specific error type
 */
export async function signOut(): Promise<void> {
  try {
    await withRetry(
      async () => {
        return await withTimeout(
          supabase.auth.signOut(),
          AUTH_CONSTANTS.TIMEOUT_MS,
          'Sign out'
        )
      },
      'signOut',
      2 // Fewer retries for sign out
    )
  } catch (error) {
    if (error instanceof AuthError) {
      throw error
    }

    const errorType = categorizeError(error)
    throw new AuthError(
      error instanceof Error ? error.message : 'Sign out failed',
      errorType,
      error
    )
  }
}

/**
 * Get current session
 * Includes timeout and basic retry
 *
 * @returns Current session or null
 * @throws {AuthError} - Throws with specific error type
 */
export async function getSession() {
  try {
    const result = await withRetry(
      async () => {
        return await withTimeout(
          supabase.auth.getSession(),
          AUTH_CONSTANTS.TIMEOUT_MS,
          'Get session'
        )
      },
      'getSession',
      2 // Fewer retries for session checks
    )

    const { data, error } = result
    if (error) {
      const errorType = categorizeError(error)
      throw new AuthError(
        error.message || 'Failed to get session',
        errorType,
        error
      )
    }

    return data.session
  } catch (error) {
    if (error instanceof AuthError) {
      throw error
    }

    const errorType = categorizeError(error)
    throw new AuthError(
      error instanceof Error ? error.message : 'Failed to get session',
      errorType,
      error
    )
  }
}

/**
 * Listen to auth state changes
 * No retry logic as this is a subscription
 *
 * @param callback - Function to call when auth state changes
 * @returns Unsubscribe function
 */
export function onAuthStateChange(callback: (session: unknown) => void) {
  return supabase.auth.onAuthStateChange((_event, session) => {
    callback(session)
  })
}

/**
 * Check if Supabase is configured
 */
export function isSupabaseConfigured(): boolean {
  return !!(supabaseUrl && supabaseAnonKey && supabaseUrl !== 'undefined' && supabaseAnonKey !== 'undefined')
}
