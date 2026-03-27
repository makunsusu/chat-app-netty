FROM maven:3.8-openjdk-11-slim AS build
WORKDIR /app
COPY pom.xml .
RUN mvn dependency:go-offline -B
COPY src ./src
RUN mvn clean package -DskipTests -q

FROM openjdk:11-jre-slim
WORKDIR /app
COPY --from=build /app/target/chat-app-netty-1.0.0.jar app.jar
EXPOSE 8080 8888
ENTRYPOINT ["java", "-jar", "app.jar"]
