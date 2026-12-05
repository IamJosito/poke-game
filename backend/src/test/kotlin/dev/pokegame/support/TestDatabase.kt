package dev.pokegame.support

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres

/** A real, throwaway PostgreSQL server, so tests need neither Docker nor a local install. */
fun startPostgres(): EmbeddedPostgres = EmbeddedPostgres.start()

fun EmbeddedPostgres.jdbcUrl(): String = getJdbcUrl("postgres", "postgres")
