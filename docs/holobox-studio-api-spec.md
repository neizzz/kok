# Holobox Studio API 연동 규격서

Kok Studio(`스튜디오 > Holobox > 페르소나 생성 / 리액션 생성`)가 Holobox 서버에 **페르소나 프로필**과 **페르소나별 리액션**을 즉시 반영하기 위해 Holobox 서버 측에서 제공해야 하는 HTTP API 규격입니다.

- **Kok 백엔드 환경변수**:
  - `HOLOBOX_API_BASE_URL` (기본값: `http://host.docker.internal:4100`)
  - `HOLOBOX_API_TOKEN` (선택: 설정 시 모든 요청에 `Authorization: Bearer <token>` 헤더 포함)
- **Kok 측 클라이언트 구현**: `backend/src/infrastructure/holobox/HoloboxHttpGateway.ts`

---

## 1. 헬스 체크

### `GET /api/studio/health`

Kok Studio UI 상단의 `API 연결됨 / API 미연결` 상태 배지 표시에 사용합니다.

**Response `200 OK`**
```json
{
  "ok": true,
  "version": "1.0.0",
  "message": "Holobox Studio API ready"
}
```

---

## 2. 페르소나 목록 조회

### `GET /api/studio/personas`

Holobox에 현재 등록된 방송인 프로필 목록을 반환합니다. Kok의 **리액션 생성** 대상 선택 및 **페르소나 생성** 덮어쓰기 목록에 사용됩니다.

**Response `200 OK`**
```json
{
  "personas": [
    {
      "id": "vivi",
      "name": "비비",
      "base_theme": "vivi",
      "has_vrm": true,
      "has_voice": true,
      "has_prompt": true,
      "reactions_count": 3,
      "updated_at": "2027-01-01T05:00:00.000Z"
    }
  ]
}
```

*(배열을 루트로 바로 반환해도 Kok 클라이언트가 호환 파싱합니다.)*

---

## 3. 페르소나 프로필 생성 / 즉시 적용

### `PUT /api/studio/personas/:personaId`

Kok Studio **「페르소나 생성」**에서 선택한 목소리·VRM·프롬프트를 Holobox 프로필에 즉시 생성/갱신합니다.

- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  - `manifest` *(string, required)*: JSON 문자열
    ```json
    {
      "id": "haneul",
      "name": "하늘",
      "base_theme": "vivi",
      "prompt": "심야 라디오 스타일의 차분하고 재치 있는 버추얼 방송인...",
      "traits": null,
      "voice_meta": {
        "voice": "host-haneul",
        "style_blend": { "F2": 0.6, "F4": 0.4 },
        "processing": { "kind": "custom", "formant_shift": 1.02 },
        "instruct": "차분하고 따뜻한 20대 여성 스트리머",
        "recipe_url": null,
        "tts_engine": "supertonic",
        "speed": 1.03
      },
      "vrm_url": null,
      "voice_url": null,
      "source_asset_ids": {
        "vrm_asset_id": "asset_vrm_1",
        "voice_asset_id": "asset_voice_1",
        "prompt_asset_id": "asset_prompt_1"
      }
    }
    ```
  - `vrm` *(file, optional)*: `.vrm` 바이너리 (`model/gltf-binary`). Kok 볼륨에 미러링된 파일이 있으면 바이너리로 첨부되며, 미러링되지 않은 경우 `manifest.vrm_url`에 원본 URL이 전달됩니다.
  - `voice` *(file, optional)*: `.wav` / `.mp3` 바이너리. 미러링되지 않은 경우 `manifest.voice_url`에 원본 URL이 전달됩니다.

**Holobox 서버 권장 처리**
1. `vrm` 첨부 시 `assets/broadcast/<personaId>.vrm` 등 프로필 아바타 경로에 저장
2. `voice` / `voice_meta` 첨부 시 보이스 샘플 및 `voice.jsonc` 갱신
3. `manifest.prompt`, `manifest.name`, `manifest.base_theme`를 `personas/<personaId>.jsonc`에 반영
4. 실행 중인 `/stage` · `/control` 클라이언트에 SSE로 프로필 갱신 이벤트 브로드캐스트

**Response `200 OK` (또는 `201 Created`)**
```json
{
  "applied": true,
  "persona_id": "haneul",
  "profile_path": "personas/haneul.jsonc",
  "uploaded_files": ["vrm-haneul.vrm", "voice-haneul.wav"],
  "message": "Holobox 프로필 '하늘'(haneul)에 적용되었습니다."
}
```

---

## 4. 페르소나별 리액션 목록 조회

### `GET /api/studio/personas/:personaId/reactions`

특정 페르소나에 등록된 리액션 목록을 반환합니다.

**Response `200 OK`**
```json
{
  "reactions": [
    {
      "id": "superchat-dance-1",
      "persona_id": "haneul",
      "name": "1만원 슈퍼챗 포인트 댄스",
      "trigger_type": "superchat",
      "trigger_keywords": [],
      "min_superchat_krw": 10000,
      "has_vrma": true,
      "has_audio": true,
      "has_backdrop": true,
      "has_camera_timeline": true,
      "has_stage_spec": true,
      "updated_at": "2027-01-01T05:10:00.000Z"
    }
  ]
}
```

---

## 5. 페르소나 리액션 생성 / 반영

### `PUT /api/studio/personas/:personaId/reactions/:reactionId`

Kok Studio **「리액션 생성」**에서 선택한 VRMA·배경·카메라 연출 조합을 대상 페르소나의 리액션으로 등록/갱신합니다.

- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  - `manifest` *(string, required)*: JSON 문자열
    ```json
    {
      "id": "superchat-dance-1",
      "persona_id": "haneul",
      "name": "1만원 슈퍼챗 포인트 댄스",
      "trigger_type": "superchat",
      "trigger_keywords": [],
      "min_superchat_krw": 10000,
      "base_theme": "bongpro",
      "camera_timeline": {
        "loop": true,
        "totalDuration": 16,
        "cues": [
          { "at": 0, "duration": 4, "preset": "front-full", "transition": "cut", "fov": 35 }
        ]
      },
      "stage_spec": {
        "baseTheme": "bongpro",
        "particles": "sparkles",
        "strobeBpm": 124
      },
      "vrma_url": null,
      "audio_url": null,
      "backdrop_url": null,
      "activate_now": false,
      "source_asset_ids": {
        "vrma_asset_id": "asset_rig_1",
        "backdrop_asset_id": "asset_bg_1",
        "camera_asset_id": "asset_cam_1"
      }
    }
    ```
    - `trigger_type`: `"manual" | "superchat" | "keyword" | "dance" | "idle"`
  - `vrma` *(file, optional)*: `.vrma` 모션 바이너리 (`model/gltf-binary`)
  - `audio` *(file, optional)*: 리깅 사운드 오디오 바이너리 (`audio/mpeg`, `audio/wav`)
  - `backdrop` *(file, optional)*: 무대 배경 이미지 바이너리 (`image/png`, `image/jpeg`, `image/webp`)

**Holobox 서버 권장 처리**
1. 첨부 파일(`vrma`, `audio`, `backdrop`)을 `assets/reactions/<personaId>/<reactionId>/` 하위에 저장
2. `manifest`의 트리거 규칙·카메라 타임라인·무대 스펙을 페르소나 리액션 레지스트리에 업서트
3. `activate_now === true`인 경우 `/stage`에 즉시 해당 리액션 재생 이벤트 브로드캐스트

**Response `200 OK` (또는 `201 Created`)**
```json
{
  "applied": true,
  "persona_id": "haneul",
  "reaction_id": "superchat-dance-1",
  "uploaded_files": ["vrma-dance.vrma", "audio-beat.mp3", "backdrop-neon.png"],
  "activated": false,
  "message": "'haneul' 페르소나에 리액션 '1만원 슈퍼챗 포인트 댄스'이(가) 반영되었습니다."
}
```

---

## 6. 에러 응답 형식

`4xx` / `5xx` 응답 시 아래 형식의 JSON을 반환하면 Kok UI에 그대로 안내됩니다.

```json
{
  "detail": "에러 사유 메시지"
}
```
