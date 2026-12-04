import "server-only";

export function signupOpen(): boolean {
  return process.env.NODE_ENV === "development"
    && process.env.AUTH_ALLOW_SIGNUP === "true";
}