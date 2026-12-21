# Kok Studio — n8n 컨텐츠 생성 자동화 & Human-in-the-Loop 검토 서비스

n8n을 워크플로 엔진으로 사용하여 **컨텐츠 유형(Blueprint)마다 커스텀 n8n 워크플로를 연결·실행**하고, n8n의 **Wait 노드(Human-in-the-Loop)** 를 통해 Web UI에서 산출물을 검토한 뒤 **폐기(버리기) / 피드백 기반 재생성 / 수정 후 승인 / 후속 워크플로 실행**까지 이어가는 서비스입니다.

## 아키텍처

- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS + TanStack Query (`http://localhost:24100` → 내부 `5173`)
- **Backend**: Node.js 22 + TypeScript + Fastify + MongoDB Driver + Zod (Clean Architecture, `http://localhost:24200` → 내부 `8000`)
- **Workflow Engine**: 외부 n8n 인스턴스 연동 (본 프로젝트의 `docker-compose.yml`에 포함되지 않으며, 별도 운영 중인 n8n에 API/Webhook으로 연결)
- **Database**: MongoDB 7 (`127.0.0.1:24400` 로컬 전용 바인딩 → 내부 `27017`, 앱 도메인 데이터 전용)

## 빠른 시작 (Docker Compose)

사전에 별도 n8n 인스턴스가 실행 중이어야 합니다.

```bash
cp .env.example .env
# .env에서 외부 n8n 주소(N8N_BASE_URL, N8N_PUBLIC_URL, N8N_API_KEY)와 CALLBACK_BASE_URL을 환경에 맞게 설정
docker compose up --build -d
```

1. **n8n API Key 발급**: 운영 중인 n8n의 **Settings → n8n API**에서 API Key 발급
2. **Web UI 연동**: `http://localhost:24100/settings` 접속 → API Key 및 Public URL 저장 → **n8n 연결 테스트**
3. **스타터 워크플로 임포트**: 같은 화면에서 **스타터 워크플로 n8n 자동 임포트** 클릭 → 생성된 2개 워크플로를 활성화
4. **컨텐츠 생성 & HITL 검토**: **컨텐츠 워크플로** 메뉴에서 `기술 블로그 포스트 (HITL)` 실행 → 검토 대기함에서 초안 확인 → 재생성(Revise) / 인라인 수정 후 승인(Approve) / 폐기(Discard) / 후속 워크플로 실행

> **개인 서버 외부 접속 시 팁**: 다른 기기에서 서버 IP(예: `192.168.0.10`)나 도메인으로 접속할 경우 `.env`의 `N8N_PUBLIC_URL`, `CALLBACK_BASE_URL`, `VITE_API_BASE_URL`, `CORS_ORIGINS`를 서버 IP/도메인에 맞게 설정한 뒤 `docker compose up --build -d`로 기동하면 됩니다. MongoDB는 보안을 위해 호스트 `127.0.0.1:24400`에만 바인딩됩니다.

## 외부 n8n 연동 환경변수

`.env`에서 아래 값을 운영 중인 n8n 환경에 맞게 설정합니다.

- `N8N_BASE_URL`: 백엔드 컨테이너에서 접근 가능한 n8n 주소 (같은 호스트면 `http://host.docker.internal:5678`, 원격이면 `https://n8n.example.com`)
- `N8N_PUBLIC_URL`: 브라우저에서 n8n 에디터를 열 때 사용하는 주소 (예: `https://n8n.example.com` 또는 `http://localhost:5678`)
- `N8N_API_KEY`: n8n API Key (Web UI `/settings`에서도 저장 가능)
- `CALLBACK_BASE_URL`: n8n에서 본 백엔드로 콜백을 보낼 수 있는 주소 (같은 호스트 Docker n8n이면 `http://host.docker.internal:24200`, 원격 n8n이면 외부에서 접근 가능한 백엔드 주소)

## n8n Human-in-the-Loop 콜백 규약

모든 콜백 요청에는 `X-Webhook-Secret: <callback_token>` 헤더가 필요합니다.

- **체크포인트 등록 (Wait 노드 직전)**: `POST /api/webhooks/n8n/checkpoint`
  ```json
  {
    "job_id": "{{ $json.job_id }}",
    "step_key": "draft_review",
    "step_name": "초안 검토",
    "resume_url": "{{ $execution.resumeUrl }}",
    "n8n_execution_id": "{{ $execution.id }}",
    "artifact": {
      "content_type": "markdown",
      "title": "제목",
      "body": "# 마크다운 본문",
      "media": [],
      "metadata": {}
    },
    "available_actions": ["approve", "revise", "discard"]
  }
  ```
- **최종 완료**: `POST /api/webhooks/n8n/complete`
- **오류 통지**: `POST /api/webhooks/n8n/error`

## 로컬 개발 & 테스트

```bash
# Backend 테스트 및 빌드
cd backend
pnpm install
pnpm test
pnpm build

# Frontend 타입 체크 및 빌드
cd frontend
pnpm install
pnpm build
```
