# 03. Standard Response Contract & Token Refresh Flow

This handbook provides the exact JSON response specification and token refresh mechanics for **Web Frontend, Mobile App (Flutter), and 3rd-Party API Consumers**.

---

## 1. Unified API Response Envelope

Every HTTP response returned by the backend conforms to the standardized `ApiResponse<T>` contract:

### A. Success Response (`200 OK`, `201 Created`)
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Student created successfully",
  "data": {
    "id": "6730a84b01e3d09a259c4112",
    "rollNumber": "STU-2026-001",
    "firstName": "Sanjay",
    "lastName": "Kumar",
    "grade": "10",
    "section": "A",
    "status": "active"
  },
  "meta": {
    "timestamp": "2026-11-10T14:30:00.000Z"
  }
}
```

### B. Paginated List Response
When querying collections (e.g. `GET /api/v1/students?page=1&limit=10`):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Students retrieved successfully",
  "data": [
    { "id": "1", "name": "Alice" },
    { "id": "2", "name": "Bob" }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 45,
      "totalPages": 5,
      "hasNextPage": true,
      "hasPrevPage": false
    },
    "timestamp": "2026-11-10T14:30:00.000Z"
  }
}
```

### C. Standard Error Response (`400`, `401`, `403`, `404`, `409`, `429`, `500`)
```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed on submitted fields",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "email",
        "message": "Invalid email address format"
      },
      {
        "field": "password",
        "message": "Password must be at least 8 characters long"
      }
    ]
  },
  "meta": {
    "timestamp": "2026-11-10T14:30:00.000Z"
  }
}
```

---

## 2. Standard HTTP Status Codes

| Status Code | Meaning | When it is returned |
|---|---|---|
| **200 OK** | Success | Standard read/update/delete operations. |
| **201 Created** | Created | Resource created (e.g. registration, student created). |
| **400 Bad Request** | Validation Failure | Zod schema validation rejected the request body or query params. |
| **401 Unauthorized** | Token Expired / Invalid | Missing Bearer token or token expired (Triggers client refresh flow). |
| **403 Forbidden** | Role Insufficient | Authenticated user lacks required role (e.g. USER trying to delete Tenant). |
| **404 Not Found** | Resource Missing | Document ID or tenant does not exist. |
| **409 Conflict** | Duplicate Resource | Unique constraint violated (e.g. duplicate email in same tenant). |
| **429 Too Many Requests** | Rate Limit Exceeded | Exceeded 100 requests / 15 mins (Global) or 20 requests / 15 mins (Auth). |
| **500 Server Error** | Internal Exception | Unhandled runtime exception (Sanitized in production). |

---

## 3. Stateless JWT + Device Refresh Token Lifecycle

To achieve infinite horizontal scalability while preserving device-level session security:
1. **Access Token (`accessToken`)**: Short-lived (15 minutes), completely **stateless**. Verified mathematically in memory without database lookups.
2. **Refresh Token (`refreshToken`)**: Long-lived (7 days), hashed and stored in the database within `user.sessions.refreshTokenHash`.

```
Client App                             Backend Server                         MongoDB
    │                                        │                                   │
    │── 1. POST /api/v1/auth/login ─────────>│                                   │
    │   (email, password, platform, deviceId)│── Verify credentials ────────────>│
    │                                        │<─ User valid ─────────────────────│
    │                                        │── Store hashed refreshToken ─────>│
    │<─ Return { accessToken, refreshToken }─│                                   │
    │                                        │                                   │
    │── 2. Normal Request with accessToken ─>│                                   │
    │   Authorization: Bearer <accessToken>  │── jwt.verify (In-Memory, 0 DB) ───│
    │<─ 200 OK Data Response ────────────────│                                   │
    │                                        │                                   │
    │   ... 15 minutes pass (Token expires)  │                                   │
    │                                        │                                   │
    │── 3. Request with expired token ──────>│                                   │
    │<─ 401 Unauthorized (TOKEN_EXPIRED) ────│                                   │
    │                                        │                                   │
    │── 4. POST /api/v1/auth/refresh ───────>│                                   │
    │   Body: { refreshToken }               │── Lookup session by hash ────────>│
    │                                        │<─ Session active ─────────────────│
    │<─ Return new { accessToken } ──────────│                                   │
    │                                        │                                   │
    │── 5. Replay original failed request ──>│                                   │
    │<─ 200 OK Data Response ────────────────│                                   │
```

---

## 4. How Frontend & Mobile Must Handle 401 Refresh

### Axios Interceptor Implementation (Web / Client)
```typescript
import axios from 'axios';

let isRefreshing = false;
let failedQueue: Array<{ resolve: (token: string) => void; reject: (err: any) => void }> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Detect 401 and prevent infinite loop on refresh route itself
    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.url?.includes('/auth/refresh')) {
      if (isRefreshing) {
        // Queue parallel requests until refresh completes
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers['Authorization'] = `Bearer ${token}`;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem('triune_refresh_token');
      if (!refreshToken) {
        // Force redirect to login
        window.location.href = '/login';
        return Promise.reject(error);
      }

      try {
        const { data } = await axios.post('/api/v1/auth/refresh', { refreshToken });
        const newAccessToken = data.data.accessToken;

        localStorage.setItem('triune_access_token', newAccessToken);
        apiClient.defaults.headers.common['Authorization'] = `Bearer ${newAccessToken}`;
        originalRequest.headers['Authorization'] = `Bearer ${newAccessToken}`;

        processQueue(null, newAccessToken);
        return apiClient(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        localStorage.clear();
        window.location.href = '/login';
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);
```

### Flutter / Dart (Dio Interceptor Guide)
```dart
class AuthInterceptor extends QueuedInterceptor {
  final Dio dio;
  AuthInterceptor(this.dio);

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) async {
    if (err.response?.statusCode == 401 && !err.requestOptions.path.contains('/auth/refresh')) {
      final refreshToken = await SecureStorage.getRefreshToken();
      if (refreshToken == null) {
        return handler.reject(err);
      }

      try {
        // Call refresh endpoint
        final refreshResponse = await dio.post('/api/v1/auth/refresh', data: {
          'refreshToken': refreshToken
        });

        final newAccessToken = refreshResponse.data['data']['accessToken'];
        await SecureStorage.setAccessToken(newAccessToken);

        // Update headers and retry original request
        final options = err.requestOptions;
        options.headers['Authorization'] = 'Bearer $newAccessToken';
        final cloneReq = await dio.fetch(options);
        return handler.resolve(cloneReq);
      } catch (e) {
        await SecureStorage.clear();
        // Route to Login screen
        return handler.reject(err);
      }
    }
    return handler.next(err);
  }
}
```
