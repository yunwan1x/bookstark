# For resource-limited local image builds, run ./deploy/docker/build.sh.
# Stage 1: Build (production mode embeds static/templates/conf into binary)
ARG GO_BUILDER_IMAGE=golang:1.26-alpine
FROM --platform=$BUILDPLATFORM ${GO_BUILDER_IMAGE} AS builder
WORKDIR /src
ARG ALPINE_MIRROR=
ARG GOPROXY=https://proxy.golang.org,direct
RUN if [ -n "$ALPINE_MIRROR" ]; then \
        sed -i "s|https://dl-cdn.alpinelinux.org/alpine|${ALPINE_MIRROR%/}|g" /etc/apk/repositories; \
    fi && \
    apk add --no-cache python3 upx
COPY go.mod go.sum ./
ARG GOMEMLIMIT=300MiB
ARG GOMAXPROCS=1
RUN go mod download
COPY . .
ARG GOFLAGS=-p=1
ARG COMMIT
ARG TARGETOS
ARG TARGETARCH
# Inject version for cache busting (git commit, fallback to build timestamp)
# timetzdata tag embeds timezone database into the binary
RUN --mount=type=cache,id=bookstark-go-${TARGETOS}-${TARGETARCH},target=/root/.cache/go-build \
    python3 -u build.py --build --upx --tags timetzdata \
    --goos "$TARGETOS" --goarch "$TARGETARCH" --output bookstark

# Stage 2: Runtime
FROM alpine:latest
ARG COMMIT=unknown
LABEL org.opencontainers.image.revision="${COMMIT}"
COPY --from=builder /src/bookstark /bookstark
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
EXPOSE 8089
VOLUME /data
ENV DB_PATH=/data/bookstark.db
ENTRYPOINT ["/bookstark"]
