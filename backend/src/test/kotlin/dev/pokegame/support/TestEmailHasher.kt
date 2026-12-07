package dev.pokegame.support

import dev.pokegame.auth.EmailHasher
import dev.pokegame.wallet.GuestWalletSigner

const val TEST_EMAIL_HASH_KEY = "test-only-email-hash-key-0123456789"

val testEmailHasher = EmailHasher(TEST_EMAIL_HASH_KEY)

val testGuestWallets = GuestWalletSigner(TEST_EMAIL_HASH_KEY)

/** Codes hashed with the test key. */
val testCodes = dev.pokegame.auth.VerificationCodes(TEST_EMAIL_HASH_KEY)
