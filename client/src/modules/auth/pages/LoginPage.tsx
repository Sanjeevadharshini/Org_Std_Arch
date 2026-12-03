import React, { useState, useEffect } from "react";
import { Eye, EyeOff, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { authService } from "../../../services/auth.service";
import { getErrorMessage } from "../../../services/api";
import { isValidEmail } from "../../../utils";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import type { AuthUser } from "../../../types/auth.types";

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  // const [defaultEmail, defaultPass] = ["superadmin@triune.com", "Admin@123"];
  const [defaultEmail, defaultPass] = ["owner@gmail.com", "123456789"];
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState(defaultPass);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    const sessionExpired = sessionStorage.getItem("triune_session_expired");
    if (sessionExpired) {
      sessionStorage.removeItem("triune_session_expired");
      const message = "Your session has timed out. Please sign in again.";
      setError(message);
      toast.info(message);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let hasError = false;

    if (!email.trim()) {
      setEmailError("Email address is required.");
      hasError = true;
    } else if (!isValidEmail(email)) {
      setEmailError(
        "Please enter a valid email address (e.g. name@domain.com).",
      );
      hasError = true;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError("Password is required.");
      hasError = true;
    } else if (password.length < 6) {
      setPasswordError("Password must be at least 6 characters.");
      hasError = true;
    } else {
      setPasswordError(null);
    }

    if (hasError) return;

    setLoading(true);

    try {
      const data = await authService.login({
        email,
        password,
      });

      onLoginSuccess(data.user);
    } catch (err: unknown) {
      const message = getErrorMessage(
        err,
        "Login failed. Please check your credentials.",
      );
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        backgroundColor: "var(--bg-page)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "var(--bg-surface)",
          padding: "36px",
          borderRadius: "12px",
          border: "1px solid var(--border)",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "28px" }}>
          <h2
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            TTM Message Hub
          </h2>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "14px",
              marginTop: "6px",
            }}
          >
            Enterprise WhatsApp Cloud API Gateway
          </p>
        </div>

        {error && (
          <div className="alert-banner-danger" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          style={{ display: "flex", flexDirection: "column", gap: "16px" }}
        >
          <Input
            label="Email Address"
            type="email"
            value={email}
            required
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(null);
            }}
            error={emailError || undefined}
            placeholder="demo@triune.com"
          />

          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            value={password}
            required
            onChange={(e) => {
              setPassword(e.target.value);
              if (passwordError) setPasswordError(null);
            }}
            error={passwordError || undefined}
            placeholder="••••••••"
            rightElement={
              <button
                type="button"
                tabIndex={-1}
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="input-eye-btn"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <Button
            type="submit"
            variant="primary"
            loading={loading}
            style={{ width: "100%", padding: "12px", marginTop: "8px" }}
          >
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </form>

        <div
          style={{
            marginTop: "24px",
            padding: "14px",
            background: "var(--table-header-bg)",
            border: "1px solid var(--border)",
            borderRadius: "6px",
            fontSize: "12px",
            color: "var(--text-muted)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "6px",
            }}
          >
            <strong style={{ color: "var(--text-primary)" }}>
              🛡️ Master Seed Account:
            </strong>
            <button
              type="button"
              onClick={() => {
                setEmail(defaultEmail);
                setPassword(defaultPass);
                setEmailError(null);
                setPasswordError(null);
                setError(null);
              }}
              style={{
                fontSize: "11px",
                color: "var(--primary)",
                fontWeight: 600,
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 0,
              }}
            >
              Fill Credentials
            </button>
          </div>
          <div>
            Email:{" "}
            <code style={{ color: "var(--text-primary)", fontWeight: 600 }}>
              {defaultEmail}
            </code>
          </div>
          <div style={{ marginTop: "2px" }}>
            Password: <code>{defaultPass}</code>
          </div>
          <div style={{ marginTop: "4px", fontSize: "11px" }}>
            Tenant owners & team members sign in directly with their assigned
            email — their dedicated workspace DB resolves automatically.
          </div>
        </div>
      </div>
    </div>
  );
};
