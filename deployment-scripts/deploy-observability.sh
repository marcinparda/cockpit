#!/bin/bash
# Deploys Grafana, Loki, Prometheus, Tempo, Alloy and the Faro gate (docs/deployment/OBSERVABILITY.md). Triggered manually by the
# "Deploy Observability" workflow, apart from the API and the Apps. Config files come from
# ~/observability (copied by the workflow); data lives in named volumes, so a redeploy keeps it.
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

LOKI_IMAGE="grafana/loki:3.3.2"
PROMETHEUS_IMAGE="prom/prometheus:v3.1.0"
TEMPO_IMAGE="grafana/tempo:2.6.1"
ALLOY_IMAGE="grafana/alloy:v1.5.1"
GRAFANA_IMAGE="grafana/grafana:11.4.0"
FARO_GATE_IMAGE="nginx:1.30-alpine"
CONFIG_DIR="${OBSERVABILITY_CONFIG_DIR:-${HOME}/observability}"
NETWORK="observability_default"
# The Apps' source maps, one folder per App, copied there by deploy-apps.sh; Alloy reads them.
SOURCEMAPS_DIR="${SOURCEMAPS_DIR:-${HOME}/sourcemaps}"

password_chars="${GRAFANA_ADMIN_PASSWORD:-}"
# A password of only spaces counts as unset.
if [[ -z "${password_chars//[[:space:]]/}" ]]; then
    echo -e "${RED}Error: Required environment variable GRAFANA_ADMIN_PASSWORD is not set${NC}" >&2
    exit 1
fi

echo -e "${YELLOW}Pulling images...${NC}"
docker pull --platform linux/arm64 "${LOKI_IMAGE}"
docker pull --platform linux/arm64 "${PROMETHEUS_IMAGE}"
docker pull --platform linux/arm64 "${TEMPO_IMAGE}"
docker pull --platform linux/arm64 "${ALLOY_IMAGE}"
docker pull --platform linux/arm64 "${GRAFANA_IMAGE}"
docker pull --platform linux/arm64 "${FARO_GATE_IMAGE}"

mkdir -p "${SOURCEMAPS_DIR}"

docker network create "${NETWORK}" 2>/dev/null || true
for volume in observability_loki_data observability_prometheus_data observability_tempo_data observability_alloy_data observability_grafana_data; do
    docker volume create "${volume}" >/dev/null
done

echo -e "${YELLOW}Stopping existing containers...${NC}"
docker rm -f faro-gate grafana alloy tempo prometheus loki 2>/dev/null || true

# Loki and Alloy publish no port: only containers on the network reach them.
echo -e "${YELLOW}Starting Loki...${NC}"
docker run -d \
  --name loki \
  --platform linux/arm64 \
  --memory 256m \
  --network "${NETWORK}" \
  --restart always \
  -v "${CONFIG_DIR}/loki/loki-config.yml:/etc/loki/loki-config.yml:ro" \
  -v observability_loki_data:/loki \
  "${LOKI_IMAGE}" \
  -config.file=/etc/loki/loki-config.yml

# Prometheus publishes no port: Alloy pushes to it and Grafana reads from it, both on the network.
echo -e "${YELLOW}Starting Prometheus...${NC}"
docker run -d \
  --name prometheus \
  --platform linux/arm64 \
  --memory 384m \
  --network "${NETWORK}" \
  --restart always \
  -v "${CONFIG_DIR}/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro" \
  -v observability_prometheus_data:/prometheus \
  "${PROMETHEUS_IMAGE}" \
  --config.file=/etc/prometheus/prometheus.yml \
  --storage.tsdb.path=/prometheus \
  --storage.tsdb.retention.time=30d \
  --web.enable-remote-write-receiver

# Tempo publishes no port: Alloy pushes traces to it and Grafana reads from it, both on the network.
echo -e "${YELLOW}Starting Tempo...${NC}"
docker run -d \
  --name tempo \
  --platform linux/arm64 \
  --memory 384m \
  --network "${NETWORK}" \
  --restart always \
  -v "${CONFIG_DIR}/tempo/tempo.yml:/etc/tempo/tempo.yml:ro" \
  -v observability_tempo_data:/var/tempo \
  "${TEMPO_IMAGE}" \
  -config.file=/etc/tempo/tempo.yml

echo -e "${YELLOW}Starting Alloy...${NC}"
docker run -d \
  --name alloy \
  --platform linux/arm64 \
  --memory 256m \
  --network "${NETWORK}" \
  --restart always \
  -v "${CONFIG_DIR}/alloy/config.alloy:/etc/alloy/config.alloy:ro" \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -v /proc:/host/proc:ro \
  -v /sys:/host/sys:ro \
  -v /:/host/root:ro \
  -v /:/rootfs:ro \
  -v /sys:/sys:ro \
  -v /var/lib/docker:/var/lib/docker:ro \
  -v "${SOURCEMAPS_DIR}:/sourcemaps:ro" \
  -v observability_alloy_data:/var/lib/alloy/data \
  "${ALLOY_IMAGE}" \
  run --storage.path=/var/lib/alloy/data /etc/alloy/config.alloy

# The Faro gate is the web Apps' only way in: it turns away other origins, big payloads and floods, and passes the rest
# to Alloy's receiver. Its port is on localhost: the Cloudflare Tunnel reaches it there.
echo -e "${YELLOW}Starting the Faro gate...${NC}"
docker run -d \
  --name faro-gate \
  --platform linux/arm64 \
  --memory 32m \
  --network "${NETWORK}" \
  --restart always \
  -p 127.0.0.1:12347:80 \
  -v "${CONFIG_DIR}/faro-gate/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
  "${FARO_GATE_IMAGE}"

# Grafana is the only published port, on localhost: the Cloudflare Tunnel reaches it there.
echo -e "${YELLOW}Starting Grafana...${NC}"
docker run -d \
  --name grafana \
  --platform linux/arm64 \
  --memory 256m \
  --network "${NETWORK}" \
  --restart always \
  -p 127.0.0.1:3000:3000 \
  -e GF_SECURITY_ADMIN_PASSWORD="${GRAFANA_ADMIN_PASSWORD}" \
  -e GF_AUTH_ANONYMOUS_ENABLED=false \
  -e GF_USERS_ALLOW_SIGN_UP=false \
  -e GF_ANALYTICS_REPORTING_ENABLED=false \
  -v "${CONFIG_DIR}/grafana/provisioning:/etc/grafana/provisioning:ro" \
  -v "${CONFIG_DIR}/grafana/dashboards:/var/lib/grafana-dashboards:ro" \
  -v observability_grafana_data:/var/lib/grafana \
  "${GRAFANA_IMAGE}"

# A bad config makes a container exit or crash-loop right after the containers start.
echo -e "${YELLOW}Checking the containers keep running...${NC}"
sleep 15
for container in loki prometheus tempo alloy faro-gate grafana; do
    if [[ "$(docker inspect -f '{{.State.Running}} {{.RestartCount}}' "${container}")" != "true 0" ]]; then
        echo -e "${RED}Error: ${container} is not running; last log lines:${NC}" >&2
        docker logs --tail 20 "${container}" >&2 || true
        exit 1
    fi
done

echo -e "${GREEN}Grafana, Loki, Prometheus, Tempo, Alloy and the Faro gate deployed; Grafana listens on 127.0.0.1:3000, the Faro gate on 127.0.0.1:12347${NC}"
