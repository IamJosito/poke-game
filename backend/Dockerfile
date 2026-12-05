FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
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
