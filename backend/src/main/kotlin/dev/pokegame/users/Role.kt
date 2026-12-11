package dev.pokegame.users

/** What an account may do. Only an ADMIN uses the admin panel; TESTER will try future features. */
enum class Role {
    USER,
    TESTER,
    ADMIN,
    ;

    companion object {
        /** An unknown value in the database is read as the least powerful role. */
        fun of(value: String?): Role = entries.firstOrNull { it.name == value } ?: USER
    }
}
