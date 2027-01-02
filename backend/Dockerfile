FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
# Downloads Gradle, the plugins, the compiler and the libraries in a layer that is reused until
# the build files change. The placeholder source is what makes Gradle fetch the compiler.
COPY gradlew build.gradle.kts settings.gradle.kts gradle.properties ./
COPY gradle gradle
RUN mkdir -p src/main/kotlin \
    && echo "fun main() = Unit" > src/main/kotlin/Placeholder.kt \
    && sh ./gradlew installDist --no-daemon \
    && rm -rf src build
COPY . .
RUN sh ./gradlew installDist --no-daemon

FROM eclipse-temurin:21-jre
RUN useradd --system --no-create-home app
COPY --from=build /app/build/install/pokegame-backend /app
USER app
# Sizes the heap for small instances (the free Render plan has 512 MB)
ENV JAVA_OPTS="-XX:MaxRAMPercentage=70"
EXPOSE 8080
ENTRYPOINT ["/app/bin/pokegame-backend"]
