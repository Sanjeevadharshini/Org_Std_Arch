# 07. API Testing with Bruno

Triune Enterprise SaaS includes a pre-configured **Bruno OpenCollection** located in `docs/bruno/Enterprice App/`.

---

## 1. Why Bruno? (Git-Native API Tracking)

Unlike Postman or Insomnia where requests are trapped in cloud accounts or proprietary blobs:
- **Plaintext YAML Storage**: Bruno saves all folders and request definitions directly as human-readable `.yml` files (`opencollection.yml`, `folder.yml`, `Login.yml`, etc.) inside your Git repository.
- **Effortless Team Git Tracking**: Whenever any developer creates, edits, or adds a new backend API, they save the request in Bruno. When the PR or commit is made, team members can instantly see in `git diff` exactly what new APIs, routes, or payload parameters were added!
- **Zero Cloud Leakage**: API keys and environment tokens never leave your local machine or version control.

---

## 2. Quickstart: Opening the Collection

1. Download and install [Bruno](https://www.usebruno.com/).
2. In Bruno, click **Open Collection**.
3. Select the folder:
   ```
   ../docs/bruno/Enterprice App/
   ```
4. In the top-right environment selector, choose **Local** (points to `http://localhost:5000/api`).
5. Run your requests! All auth tokens and tenant IDs are automatically captured and injected across subsequent requests.
