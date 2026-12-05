package dev.pokegame.config

import io.ktor.server.config.ApplicationConfig

data class DatabaseConfig(
    val url: String,
    val user: String,
    val password: String,
) {
    companion object {
        fun from(config: ApplicationConfig) = DatabaseConfig(
            url = toJdbcUrl(config.property("database.url").getString()),
            user = config.property("database.user").getString(),
            password = config.property("database.password").getString(),
        )

        /**
         * Hosting providers such as Render give `postgresql://user:password@host/database`,
         * which the JDBC driver rejects. The credentials are dropped because they are read
         * from their own properties.
         */
        private fun toJdbcUrl(url: String): String {
            if (!url.startsWith("postgres://") && !url.startsWith("postgresql://")) return url

            val location = url.substringAfter("://").substringAfterLast('@')
            return "jdbc:postgresql://$location"
        }
    }
}
