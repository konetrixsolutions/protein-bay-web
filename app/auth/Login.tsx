"use client";

import Image from "next/image";
import Link from "next/link";
import Script from "next/script";
import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { ArrowRight, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "react-toastify";
import { consumePendingAuthAction, getSafeReturnPath, markAuthenticated } from "@/lib/authSession";

type MsgCallback = (data?: unknown) => void;
type Msg91Window = Window & {
  initSendOTP?: (configuration: Record<string, unknown>) => void;
  sendOtp?: (identifier: string, success?: MsgCallback, failure?: MsgCallback) => void;
  retryOtp?: (channel: null, success?: MsgCallback, failure?: MsgCallback, reqId?: string) => void;
  verifyOtp?: (otp: string, success?: MsgCallback, failure?: MsgCallback, reqId?: string) => void;
  __proteinBayMsg91Initialized?: boolean;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL;
const widgetId = process.env.NEXT_PUBLIC_MSG91_WIDGET_ID;
const widgetToken = process.env.NEXT_PUBLIC_MSG91_WIDGET_TOKEN;

function getMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    return data?.errors?.[0]?.message || data?.message || fallback;
  }
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string")
    return error.message;
  return fallback;
}

function accessTokenFrom(data: unknown): string | null {
  if (typeof data === "string" && data.startsWith("eyJ")) return data;
  if (!data || typeof data !== "object") return null;
  const result = data as Record<string, unknown>;
  for (const key of ["access-token", "accessToken", "token"])
    if (typeof result[key] === "string") return result[key] as string;
  if (typeof result.message === "string" && result.message.startsWith("eyJ")) return result.message;
  return result.data && typeof result.data === "object" ? accessTokenFrom(result.data) : null;
}

function requestIdFrom(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const result = data as Record<string, unknown>;
  for (const key of ["reqId", "req_id", "requestId", "request_id"])
    if (typeof result[key] === "string" && result[key]) return result[key] as string;
  if (typeof result.message === "string" && /^[a-f\d]{12,}$/i.test(result.message))
    return result.message;
  return result.data ? requestIdFrom(result.data) : null;
}

function validateName(value: string) {
  const name = value.trim();
  if (!name) return "Please enter your name.";
  if (name.length < 3) return "Name must be at least 3 characters.";
  return "";
}

export default function Login({ mode = "login" }: { mode?: "login" | "signup" }) {
  const router = useRouter();
  const [activeMode, setActiveMode] = useState<"login" | "signup">(mode);
  const isSignup = activeMode === "signup";
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [nameError, setNameError] = useState("");
  const [mobile, setMobile] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [otp, setOtp] = useState("");
  const [reqId, setReqId] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [error, setError] = useState("");
  const formIsValid = (!isSignup || !validateName(name)) && /^[6-9]\d{9}$/.test(mobile);

  const changeMode = (nextMode: "login" | "signup") => {
    if (nextMode === activeMode) return;
    setActiveMode(nextMode);
    setOtpSent(false);
    setOtp("");
    setReqId("");
    setError("");
    setNameTouched(false);
    setNameError("");
    router.replace(nextMode === "signup" ? "/auth/signup" : "/auth/login");
  };

  const initializeWidget = () => {
    if (!widgetId || !widgetToken) {
      setError("OTP sign in is not configured yet. Please try again later.");
      return;
    }
    const msg = window as Msg91Window;
    if (!msg.__proteinBayMsg91Initialized) {
      if (!msg.initSendOTP) {
        setError("Unable to load OTP verification. Please refresh and try again.");
        return;
      }
      msg.initSendOTP({
        widgetId,
        tokenAuth: widgetToken,
        exposeMethods: true,
        success: () => undefined,
        failure: () => undefined,
      });
      msg.__proteinBayMsg91Initialized = true;
    }
    const waitForMethods = (attempt = 0) => {
      const current = window as Msg91Window;
      if (current.sendOtp) {
        setSdkReady(true);
        setError("");
      } else if (attempt < 40) window.setTimeout(() => waitForMethods(attempt + 1), 250);
      else
        setError(
          "OTP verification could not initialize. Check the MSG91 widget settings and refresh.",
        );
    };
    waitForMethods();
  };

  const runWidget = (invoke: (ok: MsgCallback, fail: MsgCallback) => void) =>
    new Promise<unknown>((resolve, reject) => {
      let finished = false;
      const timeout = window.setTimeout(() => {
        if (!finished) {
          finished = true;
          reject(
            new Error(
              "MSG91 did not respond. Check the widget CAPTCHA and allowed host settings, then try again.",
            ),
          );
        }
      }, 15000);
      const ok = (data?: unknown) => {
        if (!finished) {
          finished = true;
          window.clearTimeout(timeout);
          resolve(data);
        }
      };
      const fail = (reason?: unknown) => {
        if (!finished) {
          finished = true;
          window.clearTimeout(timeout);
          reject(reason);
        }
      };
      try {
        invoke(ok, fail);
      } catch (reason) {
        fail(reason);
      }
    });

  const sendOtp = async () => {
    setError("");
    if (isSignup) {
      const message = validateName(name);
      setNameTouched(true);
      setNameError(message);
      if (message) return;
    }
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (!sdkReady) {
      setError("OTP verification is still loading. Please try again in a moment.");
      return;
    }
    if (!apiUrl) {
      setError("The service is temporarily unavailable.");
      return;
    }
    setLoading(true);
    try {
      if (!isSignup) {
        const response = await axios.post(`${apiUrl}/auth/customer/exists`, { mobile });
        if (!response.data?.data?.exists) {
          setError("No account was found for this number. Please sign up first.");
          return;
        }
      }
      const result = await runWidget((ok, fail) =>
        (window as Msg91Window).sendOtp!("91" + mobile, ok, fail),
      );
      const id = requestIdFrom(result);
      if (!id)
        throw new Error(
          "MSG91 sent the OTP but did not return its request ID. Please send a new OTP.",
        );
      setReqId(id);
      setOtpSent(true);
    } catch (reason) {
      setError(getMessage(reason, "Could not send OTP. Please check the number and try again."));
    } finally {
      setLoading(false);
    }
  };

  const resendOtp = async () => {
    if (!reqId) {
      setError("Please request a new OTP.");
      return;
    }
    if (!(window as Msg91Window).retryOtp) {
      setError("MSG91 resend is not ready yet. Please try again in a moment.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await runWidget((ok, fail) =>
        (window as Msg91Window).retryOtp!(null, ok, fail, reqId),
      );
      const id = requestIdFrom(result);
      if (id) setReqId(id);
      setOtp("");
    } catch (reason) {
      setError(getMessage(reason, "Unable to resend OTP. Please wait and try again."));
    } finally {
      setLoading(false);
    }
  };

  const completePendingAction = async () => {
    let action;
    try {
      action = consumePendingAuthAction();
    } catch {
      action = null;
    }

    if (!action) {
      router.replace("/home");
      return;
    }

    const destination = getSafeReturnPath(action.returnTo);
    try {
      if (action.kind === "wishlist") {
        await axios.post(
          `${apiUrl}/wishlist`,
          { subProductId: action.subProductId },
          { withCredentials: true },
        );
        window.dispatchEvent(new Event("wishlistAdded"));
        toast.success("Added to wishlist.");
      } else if (action.kind === "cart") {
        if (action.mode === "set" && action.cartItemId) {
          await axios.patch(
            `${apiUrl}/cart/items/${action.cartItemId}`,
            { quantity: action.quantity },
            { withCredentials: true },
          );
        } else {
          await axios.post(
            `${apiUrl}/cart/items`,
            {
              productVariantId: action.productVariantId,
              quantity: action.quantity,
            },
            { withCredentials: true },
          );
        }
        window.dispatchEvent(new Event("cartUpdated"));
        toast.success(
          destination === "/cart" ? "Product added to cart." : "Product added to cart.",
        );
      }
    } catch (error) {
      const message = axios.isAxiosError(error) ? error.response?.data?.message : undefined;
      toast.error(message || "Unable to complete your pending action.");
    } finally {
      router.replace(destination);
    }
  };

  const verifyAndContinue = async () => {
    if (!/^\d{4,8}$/.test(otp)) {
      setError("Enter the OTP you received.");
      return;
    }
    if (!(window as Msg91Window).verifyOtp) {
      setError("MSG91 verification is not ready yet. Please try again in a moment.");
      return;
    }
    if (!reqId) {
      setError("Your OTP session has expired. Please send a new OTP.");
      return;
    }
    if (!apiUrl) {
      setError("The service is temporarily unavailable.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await runWidget((ok, fail) =>
        (window as Msg91Window).verifyOtp!(otp, ok, fail, reqId),
      );
      const accessToken = accessTokenFrom(result);
      if (!accessToken)
        throw new Error("MSG91 did not return a verified access token. Please try again.");
      await axios.post(
        `${apiUrl}/auth/customer/${isSignup ? "signup" : "login"}`,
        {
          ...(isSignup
            ? { name: name.trim(), referralCode: referralCode.trim() || undefined }
            : {}),
          mobile,
          accessToken,
        },
        { withCredentials: true },
      );
      markAuthenticated();
      await completePendingAction();
    } catch (reason) {
      const message = getMessage(reason, "Unable to complete sign in. Please try again.");
      if (
        !isSignup &&
        (message.toLowerCase().includes("not registered") ||
          message.toLowerCase().includes("not found") ||
          (axios.isAxiosError(reason) && reason.response?.status === 404))
      ) {
        setError("No account was found for this number. Please sign up first.");
      } else if (isSignup && axios.isAxiosError(reason) && reason.response?.status === 409) {
        setError("An account with this mobile number already exists. Please login instead.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="customer-login-page relative min-h-dvh overflow-hidden bg-[#fffaf1] text-brand-charcoal">
      <Script
        id="msg91-otp-widget"
        src="https://verify.msg91.com/otp-provider.js"
        strategy="afterInteractive"
        onReady={initializeWidget}
        onError={() =>
          setError("Could not load OTP verification. Check your connection and refresh.")
        }
      />
      <Image
        src="/images/Golden Chocolate Chip Cookies and Oats.png"
        alt=""
        fill
        priority
        sizes="100vw"
        className="pointer-events-none absolute inset-0 z-0 object-cover object-center"
      />
      <div className="pointer-events-none absolute inset-0 z-0 bg-[#fffaf1]/25" />
      <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1600px] items-center justify-center px-4 py-8 sm:px-8 lg:px-12">
        <div className="grid min-w-0 w-full items-center gap-8 lg:grid-cols-[1fr_minmax(390px,500px)] lg:gap-12 xl:gap-20">
          <section className="hidden min-w-0 -translate-y-14 px-4 lg:block xl:-translate-y-16 xl:px-10">
            <p className="mb-5 flex items-center gap-3 text-lg font-bold tracking-[0.12em] text-brand-gold-hover">
              <span className="h-0.5 w-9 bg-brand-gold-hover" />
              WELCOME TO PROTEINBAY
            </p>
            <h1 className="max-w-none text-4xl font-extrabold leading-tight tracking-tight text-brand-forest xl:text-5xl">
              Beyond Protein. Better Nutrition.
            </h1>
            <p className="mt-6 max-w-xl text-2xl font-medium leading-snug text-brand-muted">
              Discover wholesome, protein-rich foods crafted to nourish your everyday lifestyle.
            </p>
          </section>
          <section
            className="min-w-0 w-[calc(100vw-2rem)] max-w-full overflow-hidden rounded-[2rem] border border-brand-border/80 bg-white/90 p-5 shadow-[0_16px_45px_rgba(76,58,31,0.12)] backdrop-blur-sm sm:w-full sm:p-8 lg:p-9"
            style={{ width: "min(100%, calc(100vw - 2rem))", maxWidth: "calc(100vw - 2rem)" }}
          >
            <Link href="/home" aria-label="Protein Bay home" className="mx-auto mb-8 block w-fit">
              <Image
                src="/images/protein-bay-logo.jpeg"
                alt="Protein Bay"
                width={300}
                height={113}
                priority
                className="h-auto w-[230px] max-w-full mix-blend-multiply sm:w-[300px]"
              />
            </Link>
            <div className="text-center lg:hidden">
              <h1 className="max-w-full break-words text-3xl font-extrabold tracking-tight text-brand-forest">
                Welcome to ProteinBay
              </h1>
              <p className="mt-2 max-w-full break-words text-sm leading-5 text-brand-muted">
                Sign in or create an account to continue your healthy snacking journey.
              </p>
            </div>
            <div className="mt-2 grid grid-cols-2 rounded-full border-2 border-brand-border/60 bg-brand-cream/60 p-1">
              <button
                type="button"
                onClick={() => changeMode("login")}
                className={`min-h-12 rounded-full px-3 text-base font-semibold transition-colors ${!isSignup ? "bg-brand-forest text-white" : "text-brand-forest"}`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => changeMode("signup")}
                className={`min-h-12 rounded-full px-3 text-base font-semibold transition-colors ${isSignup ? "bg-brand-forest text-white" : "text-brand-forest"}`}
              >
                Create Account
              </button>
            </div>
            {otpSent && (
              <div className="mt-6 hidden text-center lg:block">
                <h1 className="text-2xl font-extrabold text-brand-charcoal">Verify your number</h1>
                <p className="mt-2 text-sm text-brand-muted">
                  Enter the code sent to your mobile number.
                </p>
              </div>
            )}
            <form
              className="mt-7 space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                if (loading) return;
                if (otpSent) void verifyAndContinue();
                else void sendOtp();
              }}
            >
              {isSignup && (
                <div>
                  <label htmlFor="customer-name" className="mb-2 block text-base font-semibold">
                    Name
                  </label>
                  <Input
                    id="customer-name"
                    value={name}
                    onChange={(event) => {
                      const value = event.target.value;
                      setName(value);
                      if (nameTouched) setNameError(validateName(value));
                    }}
                    onBlur={() => {
                      setNameTouched(true);
                      setNameError(validateName(name));
                    }}
                    autoComplete="name"
                    maxLength={50}
                    placeholder="Enter your name"
                    className={`h-14 rounded-xl bg-white text-base transition-[border-color,box-shadow] duration-200 ${nameError ? "border-destructive focus:border-destructive focus:ring-2 focus:ring-destructive/20" : "border-brand-border focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/20"}`}
                    disabled={otpSent || loading}
                  />
                  {nameError && (
                    <p role="alert" className="mt-1.5 text-sm text-destructive">
                      {nameError}
                    </p>
                  )}
                </div>
              )}
              <div>
                <label htmlFor="customer-mobile" className="mb-2 block text-base font-semibold">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-brand-forest" />
                  <span className="absolute left-11 top-1/2 -translate-y-1/2 text-base font-semibold">
                    +91
                  </span>
                  <div className="absolute left-[78px] top-2 h-10 w-px bg-brand-border" />
                  <Input
                    id="customer-mobile"
                    type="tel"
                    value={mobile}
                    onChange={(event) =>
                      setMobile(event.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    maxLength={10}
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="Enter mobile number"
                    className="h-14 rounded-xl border-brand-border bg-white pl-28 text-base transition-[border-color,box-shadow] duration-200 focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/20"
                    disabled={otpSent || loading}
                    required
                  />
                </div>
              </div>
              {isSignup && (
                <div>
                  <label htmlFor="customer-referral" className="mb-2 block text-base font-semibold">
                    Referral Code <span className="font-normal text-brand-muted">(optional)</span>
                  </label>
                  <Input
                    id="customer-referral"
                    value={referralCode}
                    onChange={(event) => setReferralCode(event.target.value.toUpperCase())}
                    autoComplete="off"
                    maxLength={32}
                    className="h-14 rounded-xl border-brand-border bg-white text-base transition-[border-color,box-shadow] duration-200 focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/20"
                    disabled={otpSent || loading}
                    placeholder="Enter referral code"
                  />
                </div>
              )}
              {otpSent && (
                <div>
                  <label htmlFor="customer-otp" className="mb-2 block text-base font-semibold">
                    OTP
                  </label>
                  <Input
                    id="customer-otp"
                    type="text"
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="Enter OTP"
                    autoFocus
                    className="h-14 rounded-xl border-brand-border bg-white text-base transition-[border-color,box-shadow] duration-200 focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/20"
                    disabled={loading}
                    required
                  />
                </div>
              )}
              <Button
                type="submit"
                variant="gold"
                disabled={loading || (!otpSent && (!sdkReady || !formIsValid))}
                className="h-14 w-full rounded-xl text-base font-semibold"
              >
                <span className="flex-1 text-center">
                  {loading
                    ? "Please wait…"
                    : otpSent
                      ? isSignup
                        ? "Verify and Sign Up"
                        : "Verify and Login"
                      : "Send OTP"}
                </span>
                {!loading && <ArrowRight className="size-5" />}
              </Button>
              {!sdkReady && !error && (
                <p role="status" className="text-center text-xs text-muted-foreground">
                  Connecting to verification service…
                </p>
              )}
              {otpSent && (
                <button
                  type="button"
                  onClick={() => void resendOtp()}
                  disabled={loading}
                  className="min-h-11 w-full text-center text-sm font-semibold text-brand-forest disabled:opacity-50"
                >
                  Resend OTP
                </button>
              )}
              {error && (
                <p
                  role="alert"
                  className="rounded-lg bg-destructive/5 p-3 text-center text-sm font-medium text-destructive"
                >
                  {error}
                </p>
              )}
              <p className="pt-1 text-center text-sm text-muted-foreground">
                {isSignup ? "Already have an account? " : "New to ProteinBay? "}
                <Link
                  href={isSignup ? "/auth/login" : "/auth/signup"}
                  onClick={(event) => {
                    event.preventDefault();
                    changeMode(isSignup ? "login" : "signup");
                  }}
                  className="font-semibold text-brand-forest"
                >
                  {isSignup ? "Login" : "Create an account"}
                </Link>
              </p>
              <p className="text-center text-xs leading-5 text-muted-foreground">
                By continuing, you agree to our{" "}
                <span className="font-semibold text-brand-forest">Terms &amp; Conditions</span> and{" "}
                <span className="font-semibold text-brand-forest">Privacy Policy</span>.
              </p>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
