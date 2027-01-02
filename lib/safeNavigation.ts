type ClientRouter = { push: (href: string) => void };

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

export const safeInternalUrl = (destination: unknown, origin: string): string => {
  if (
    typeof destination !== "string" ||
    !destination ||
    destination.trim() !== destination ||
    destination.startsWith("//") ||
    destination.includes("\\") ||
    CONTROL_CHARACTERS.test(destination)
  ) {
    throw new Error("Invalid internal navigation destination.");
  }

  let base: URL;
  let target: URL;
  try {
    base = new URL(origin);
    target = new URL(destination, base);
  } catch {
    throw new Error("Invalid internal navigation destination.");
  }

  if (
    !["http:", "https:"].includes(base.protocol) ||
    target.origin !== base.origin ||
    target.protocol !== base.protocol ||
    target.username ||
    target.password
  ) {
    throw new Error("Invalid internal navigation destination.");
  }

  return `${target.pathname}${target.search}${target.hash}`;
};

export const safeExternalUrl = (destination: unknown, allowedOrigin: string): string => {
  if (
    typeof destination !== "string" ||
    !destination ||
    destination.trim() !== destination ||
    CONTROL_CHARACTERS.test(destination)
  ) {
    throw new Error("Invalid external navigation destination.");
  }

  let allowed: URL;
  let target: URL;
  try {
    allowed = new URL(allowedOrigin);
    target = new URL(destination);
  } catch {
    throw new Error("Invalid external navigation destination.");
  }

  if (
    allowed.protocol !== "https:" ||
    allowed.username ||
    allowed.password ||
    allowed.pathname !== "/" ||
    allowed.search ||
    allowed.hash ||
    target.protocol !== "https:" ||
    target.origin !== allowed.origin ||
    target.username ||
    target.password
  ) {
    throw new Error("Invalid external navigation destination.");
  }

  return target.href;
};

export const safeReturnPath = (destination: unknown, origin: string): string => {
  let safePath: string;
  try {
    safePath = safeInternalUrl(destination, origin);
  } catch {
    return "/home";
  }

  const pathname = safePath.split(/[?#]/, 1)[0];
  return pathname === "/auth/login" || pathname === "/auth/signup" ? "/home" : safePath;
};

export const navigateInternal = (
  router: ClientRouter,
  destination: unknown,
  origin: string,
): boolean => {
  try {
    router.push(safeInternalUrl(destination, origin));
    return true;
  } catch {
    return false;
  }
};

export const assignInternalRoute = (destination: unknown, origin: string): boolean => {
  try {
    window.location.assign(safeInternalUrl(destination, origin));
    return true;
  } catch {
    return false;
  }
};

export const openTrustedExternalUrl = (destination: unknown, allowedOrigin: string): boolean => {
  try {
    window.open(safeExternalUrl(destination, allowedOrigin), "_blank", "noopener,noreferrer");
    return true;
  } catch {
    return false;
  }
};
