FROM mcr.microsoft.com/devcontainers/rust:1-bookworm

USER root

# Base utilities, Python (needed for cargo-lambda / SAM), and Node.js 22 LTS
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    gnupg \
    python3 \
    python3-pip \
    unzip \
    && mkdir -p /etc/apt/keyrings \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
      | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" \
      > /etc/apt/sources.list.d/nodesource.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# Install cargo-lambda (includes ziglang for cross-compiling to Linux ARM64 Lambda)
RUN pip3 install --no-cache-dir --break-system-packages cargo-lambda

# Install AWS CLI v2 (architecture-aware)
RUN ARCH="$(uname -m)" && \
    if [ "$ARCH" = "aarch64" ]; then AWS_ARCH="aarch64"; else AWS_ARCH="x86_64"; fi && \
    curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-${AWS_ARCH}.zip" -o /tmp/awscliv2.zip && \
    unzip -q /tmp/awscliv2.zip -d /tmp && \
    /tmp/aws/install && \
    rm -rf /tmp/aws /tmp/awscliv2.zip

# Install AWS SAM CLI (architecture-aware)
RUN ARCH="$(uname -m)" && \
    if [ "$ARCH" = "aarch64" ]; then SAM_ARCH="arm64"; else SAM_ARCH="x86_64"; fi && \
    curl -fsSL "https://github.com/aws/aws-sam-cli/releases/latest/download/aws-sam-cli-linux-${SAM_ARCH}.zip" -o /tmp/aws-sam.zip && \
    unzip -q /tmp/aws-sam.zip -d /tmp/sam-installation && \
    /tmp/sam-installation/install && \
    rm -rf /tmp/sam-installation /tmp/aws-sam.zip

# Install Wrangler globally for Cloudflare Pages deploys
RUN npm install -g wrangler

# Install just command runner (architecture-aware)
RUN curl --proto '=https' --tlsv1.2 -sSf https://just.systems/install.sh | bash -s -- --to /usr/local/bin

# Add Rust components & ARM64 Lambda musl target and ensure cargo/aws dirs are writable by vscode
RUN rustup component add rustfmt clippy && \
    rustup target add aarch64-unknown-linux-gnu aarch64-unknown-linux-musl && \
    mkdir -p /usr/local/cargo/registry /home/vscode/.aws && \
    chown -R vscode:vscode /usr/local/cargo /home/vscode/.aws

USER vscode
