export function passwordResetActionSettings() {
  const origin = typeof window !== "undefined" && window.location?.origin
    ? window.location.origin
    : "https://ojt-monitoringsystem2.web.app";

  return {
    url: `${origin}/`,
    handleCodeInApp: false,
  };
}
