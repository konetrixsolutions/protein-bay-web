"use client";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import axios from "axios";
import { toast } from "react-toastify";
import {
  Check,
  BriefcaseBusiness,
  ChevronRight,
  CircleUserRound,
  Edit3,
  Home,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { checkAuthSession, redirectToLogin } from "@/lib/authSession";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  addressFormSchema,
  type AddressFormValues,
  type ValidAddressFormValues,
} from "./address-schema";

const LocationPicker = dynamic(() => import("@/components/address/LocationPicker"), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-xl bg-brand-forest/5" />,
});

type Address = {
  id: string;
  label: string;
  recipientName: string;
  recipientMobile: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number;
  longitude: number;
  isDefault?: boolean;
};

type Profile = {
  id: string;
  name: string;
  mobile: string;
  role: string;
  referralCode: string | null;
  referredByUserId: string | null;
  referralDiscountUsed: boolean;
  addresses: Address[];
};

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const EMPTY_ADDRESS: AddressFormValues = {
  label: "Home",
  recipientName: "",
  recipientMobile: "",
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
  latitude: 0,
  longitude: 0,
  customLabel: "",
  locationConfirmed: false,
  isDefault: false,
};

const getErrorMessage = (error: unknown, fallback: string) =>
  axios.isAxiosError(error) ? error.response?.data?.message || fallback : fallback;

const formatAddress = (address: Address) =>
  [
    address.addressLine1,
    address.addressLine2,
    address.landmark,
    address.city,
    address.state,
    address.pincode,
  ]
    .filter(Boolean)
    .join(", ");

const Field = ({
  label,
  required = false,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) => (
  <label className="block">
    <span className="mb-2 block text-xs font-bold uppercase tracking-[0.12em] text-brand-charcoal">
      {label} {required && <span className="text-destructive">*</span>}
    </span>
    {children}
    {error && (
      <span role="alert" className="mt-1 block text-xs font-medium text-destructive">
        {error}
      </span>
    )}
  </label>
);

const MyProfile = () => {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const {
    control,
    setValue,
    reset,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<AddressFormValues, unknown, ValidAddressFormValues>({
    resolver: zodResolver(addressFormSchema),
    defaultValues: EMPTY_ADDRESS,
    mode: "onTouched",
    reValidateMode: "onChange",
  });
  const addressForm = useWatch({ control, defaultValue: EMPTY_ADDRESS }) as AddressFormValues;
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [locating, setLocating] = useState(false);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);
  const locationConfirmed = addressForm.locationConfirmed;

  useEffect(() => {
    const loadProfile = async () => {
      try {
        if (!(await checkAuthSession())) {
          redirectToLogin(router, { kind: "navigate", returnTo: "/my-profile" });
          return;
        }
        const response = await axios.get(`${API_URL}/auth/profile`, {
          withCredentials: true,
        });
        if (!response.data?.success)
          throw new Error(response.data?.message || "Unable to load profile.");
        setProfile(response.data.data);
      } catch (error) {
        setProfileError(getErrorMessage(error, "Unable to load your profile."));
        if (axios.isAxiosError(error) && error.response?.status === 401)
          redirectToLogin(router, { kind: "navigate", returnTo: "/my-profile" });
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [router]);

  const openNewAddress = () => {
    reset({
      ...EMPTY_ADDRESS,
      recipientName: profile?.name || "",
      recipientMobile: profile?.mobile || "",
      isDefault: !profile?.addresses.length,
    });
    setEditingAddressId(null);
    setShowAddressForm(true);
  };

  const openEditAddress = (address: Address) => {
    const presetLabel = address.label === "Home" || address.label === "Work";
    reset({
      ...EMPTY_ADDRESS,
      ...address,
      label: presetLabel ? (address.label as AddressFormValues["label"]) : "Other",
      addressLine2: address.addressLine2 || "",
      landmark: address.landmark || "",
      customLabel: presetLabel ? "" : address.label,
      latitude: Number(address.latitude),
      longitude: Number(address.longitude),
      locationConfirmed:
        Number.isFinite(Number(address.latitude)) && Number.isFinite(Number(address.longitude)),
    });
    setEditingAddressId(address.id);
    setShowAddressForm(true);
  };

  const closeAddressForm = () => {
    if (!savingAddress) {
      setShowAddressForm(false);
      setEditingAddressId(null);
    }
  };

  const updateField = (field: keyof AddressFormValues, value: string | number | boolean) =>
    setValue(field, value as never, { shouldDirty: true, shouldTouch: true, shouldValidate: true });

  const updateAddressLabel = (value: string) => {
    if (value === "Other") {
      updateField("label", "Other");
      return;
    }
    updateField("label", value);
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error(
        "Your browser does not support location access. Enter coordinates another way or use a supported browser.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setValue("latitude", Number(coords.latitude.toFixed(6)));
        setValue("longitude", Number(coords.longitude.toFixed(6)));
        setLocating(false);
        toast.success("Location coordinates added.");
      },
      (error) => {
        setLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          toast.error(
            "Location permission was denied. Allow access in your browser settings and try again.",
          );
        } else if (error.code === error.TIMEOUT) {
          toast.error("Location request timed out. Please click ‘Use current location’ again.");
        } else {
          toast.error("We could not find your location. Check your device settings and try again.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const validateAddress = () => {
    void useCurrentLocation;
    void locating;
    const requiredFields = [
      addressForm.label,
      addressForm.recipientName,
      addressForm.addressLine1,
      addressForm.city,
      addressForm.state,
    ];
    if (
      requiredFields.some((value) => !value.trim()) ||
      !/^\d{10}$/.test(addressForm.recipientMobile) ||
      !/^\d{6}$/.test(addressForm.pincode)
    ) {
      toast.error("Please complete all required address fields.");
      return false;
    }
    if (
      !locationConfirmed ||
      !Number.isFinite(Number(addressForm.latitude)) ||
      !Number.isFinite(Number(addressForm.longitude)) ||
      Number(addressForm.latitude) < -90 ||
      Number(addressForm.latitude) > 90 ||
      Number(addressForm.longitude) < -180 ||
      Number(addressForm.longitude) > 180
    ) {
      toast.error("Delivery location is required. Click ‘Use current location’ before saving.");
      return false;
    }
    return true;
  };

  const saveAddress = async (values: ValidAddressFormValues) => {
    if (savingAddress || !validateAddress()) return;

    try {
      setSavingAddress(true);
      const payload = {
        label: values.label === "Other" ? values.customLabel : values.label,
        recipientName: values.recipientName.trim(),
        recipientMobile: values.recipientMobile.trim(),
        pincode: values.pincode.trim(),
        addressLine1: values.addressLine1.trim(),
        addressLine2: values.addressLine2.trim(),
        landmark: values.landmark.trim(),
        city: values.city.trim(),
        state: values.state.trim(),
        latitude: values.latitude,
        longitude: values.longitude,
        isDefault: values.isDefault,
      };
      const response = editingAddressId
        ? await axios.patch(`${API_URL}/address/${editingAddressId}`, payload, {
            withCredentials: true,
          })
        : await axios.post(`${API_URL}/address/`, payload, {
            withCredentials: true,
          });
      if (response.data?.success === false)
        throw new Error(response.data?.message || "Unable to save address.");

      const savedAddress = response.data?.data || {};
      setProfile((current) => {
        if (!current) return current;
        const savedId = savedAddress.id || editingAddressId || crypto.randomUUID();
        const addresses = editingAddressId
          ? current.addresses.map((address) =>
              address.id === editingAddressId
                ? { ...address, ...payload, ...savedAddress }
                : address,
            )
          : [...current.addresses, { ...payload, ...savedAddress, id: savedId }];
        return {
          ...current,
          addresses: values.isDefault
            ? addresses.map((address) => ({
                ...address,
                isDefault: address.id === savedId,
              }))
            : addresses,
        };
      });
      toast.success(editingAddressId ? "Address updated." : "Address added.");
      closeAddressForm();
    } catch (error) {
      toast.error(getErrorMessage(error, "Unable to save address."));
    } finally {
      setSavingAddress(false);
    }
  };

  const deleteAddress = async (addressId: string) => {
    if (deletingAddressId) return;
    try {
      setDeletingAddressId(addressId);
      const response = await axios.delete(`${API_URL}/address/${addressId}`, {
        withCredentials: true,
      });
      if (response.data?.success === false)
        throw new Error(response.data?.message || "Unable to delete address.");
      setProfile((current) =>
        current
          ? {
              ...current,
              addresses: current.addresses.filter((address) => address.id !== addressId),
            }
          : current,
      );
      setPendingDelete(null);
      toast.success("Address removed.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Unable to delete address."));
    } finally {
      setDeletingAddressId(null);
    }
  };

  if (loading) {
    return (
      <main className="min-h-[70vh] bg-brand-cream px-4 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
          <div className="grid gap-5 md:grid-cols-2">
            <Skeleton className="h-72 rounded-[24px]" />
            <Skeleton className="h-72 rounded-[24px]" />
          </div>
        </div>
      </main>
    );
  }

  if (profileError || !profile) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-brand-cream px-4">
        <section className="max-w-md text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-brand-forest">
            <CircleUserRound size={30} />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-brand-charcoal">
            Your profile is unavailable
          </h1>
          <p className="mt-2 text-sm leading-6 text-brand-muted">
            {profileError || "Please sign in to view your account."}
          </p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </section>
      </main>
    );
  }

  return (
    <main className="shop-page bg-brand-cream px-3 py-5 sm:px-6 sm:py-8 lg:px-10">
      <div className="shop-wrap mx-auto w-full max-w-[2400px]">
        <div className="mb-5 flex items-center gap-2 text-sm font-semibold text-brand-charcoal sm:mb-6">
          <span>Home</span>
          <ChevronRight size={14} />
          <span className="text-brand-forest">My profile</span>
        </div>
        <div className="mb-6 flex flex-col gap-3 border-b border-brand-border pb-5 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">
              Your account
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-charcoal sm:text-4xl 2xl:text-[2.75rem]">
              My Profile
            </h1>
            <p className="mt-2 max-w-xl text-base leading-6 text-brand-charcoal/75">
              Manage your personal information and delivery addresses.
            </p>
          </div>
        </div>
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(320px,0.78fr)_minmax(0,1.22fr)] xl:gap-6 2xl:gap-8">
          <section className="min-w-0 rounded-[24px] border border-brand-border bg-white p-5 shadow-[0_8px_26px_rgba(39,42,35,0.07)] sm:p-7 2xl:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-brand-forest/8 text-brand-forest">
                  <CircleUserRound size={22} />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-forest">
                    Account details
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-brand-charcoal">
                    Personal information
                  </h2>
                </div>
              </div>
            </div>
            <div className="mt-6 divide-y divide-brand-border rounded-2xl border border-brand-border bg-brand-cream/55 px-4">
              <div className="py-4">
                <p className="text-sm font-semibold text-brand-charcoal/70">Full name</p>
                <p className="mt-1 break-words text-lg font-bold text-brand-charcoal">
                  {profile.name}
                </p>
              </div>
              <div className="py-4">
                <p className="text-sm font-semibold text-brand-charcoal/70">Mobile number</p>
                <p className="mt-1 text-lg font-bold text-brand-charcoal">+91 {profile.mobile}</p>
              </div>
              <div className="py-4">
                <p className="text-sm font-semibold text-brand-charcoal/70">Referral code</p>
                <p className="mt-1 break-all text-lg font-bold tracking-wide text-brand-charcoal">
                  {profile.referralCode || "No referral code yet"}
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-brand-forest/5 px-4 py-3 text-sm leading-5 text-brand-charcoal/75">
              Your personal details are managed securely. You can update your saved delivery
              addresses here.
            </div>
          </section>
          <section className="min-w-0 rounded-[24px] border border-brand-border bg-white p-5 shadow-[0_8px_26px_rgba(39,42,35,0.07)] sm:p-7 2xl:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-brand-forest/8 text-brand-forest">
                  <MapPin size={21} />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-forest">
                    Delivery preferences
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-brand-charcoal">Saved addresses</h2>
                  <p className="mt-1 text-sm text-brand-charcoal/70">
                    {profile.addresses.length} saved{" "}
                    {profile.addresses.length === 1 ? "address" : "addresses"}
                  </p>
                </div>
              </div>
              <Button
                variant="gold"
                className="min-h-11 self-start rounded-xl px-4 sm:self-auto"
                onClick={openNewAddress}
              >
                <Plus size={16} /> Add address
              </Button>
            </div>
            {profile.addresses.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-brand-border bg-brand-cream px-5 py-8 text-center">
                <MapPin className="mx-auto text-brand-forest" size={28} />
                <h3 className="mt-3 font-bold text-brand-charcoal">No saved addresses</h3>
                <p className="mt-1 text-sm text-brand-charcoal/70">
                  Add one now for a faster checkout.
                </p>
                <button
                  type="button"
                  onClick={openNewAddress}
                  className="mt-4 text-sm font-bold text-brand-forest "
                >
                  Create your first address
                </button>
              </div>
            ) : (
              <div className="mt-6 max-w-[1500px] space-y-4">
                {profile.addresses.map((address) => (
                  <article
                    key={address.id}
                    className="group rounded-2xl border border-brand-border bg-brand-cream/45 p-4 shadow-sm transition-[background-color,border-color,box-shadow] duration-200 hover:border-brand-forest/35 hover:bg-white hover:shadow-md sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 gap-3">
                        <div className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-2xl border border-brand-forest/10 bg-brand-forest/8 text-brand-forest">
                          {address.label.toLowerCase() === "home" ? (
                            <Home size={19} />
                          ) : address.label.toLowerCase() === "work" ? (
                            <BriefcaseBusiness size={19} />
                          ) : (
                            <MapPin size={19} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-brand-charcoal">
                              {address.label}
                            </h3>
                            {address.isDefault && (
                              <span className="rounded-full border border-brand-forest/15 bg-brand-forest/10 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-brand-forest">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="mt-2 break-words text-sm font-semibold text-brand-charcoal">
                            {address.recipientName} · {address.recipientMobile}
                          </p>
                          <p className="mt-2 break-words text-sm leading-6 text-brand-charcoal/80">
                            {formatAddress(address)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditAddress(address)}
                          aria-label={`Edit ${address.label} address`}
                          className="grid size-11 place-items-center rounded-xl border border-transparent bg-white text-brand-forest transition-colors hover:border-brand-forest/20 hover:bg-brand-forest/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest/30"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(address.id)}
                          disabled={deletingAddressId === address.id}
                          aria-label={`Delete ${address.label} address`}
                          className="grid size-11 place-items-center rounded-xl border border-transparent bg-white text-destructive transition-colors hover:border-destructive/20 hover:bg-destructive/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/30"
                        >
                          {deletingAddressId === address.id ? (
                            <Loader2 className="animate-spin" size={15} />
                          ) : (
                            <Trash2 size={15} />
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open && !deletingAddressId) setPendingDelete(null);
        }}
      >
        <AlertDialogContent className="bg-brand-cream text-brand-charcoal">
          <AlertDialogTitle>Delete saved address?</AlertDialogTitle>
          <AlertDialogDescription>
            This address will be removed from your saved delivery addresses.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!deletingAddressId}>Cancel</AlertDialogCancel>
            <Button
              disabled={!!deletingAddressId}
              className="border-destructive bg-destructive text-white"
              onClick={() => pendingDelete && deleteAddress(pendingDelete)}
            >
              {deletingAddressId ? "Deleting..." : "Delete address"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog
        open={showAddressForm}
        onOpenChange={(open) => {
          if (!open) closeAddressForm();
        }}
      >
        <DialogContent
          showCloseButton={false}
          onInteractOutside={(event) => {
            const target = event.target;
            if (target instanceof Element && target.closest('[data-slot="select-content"]')) {
              event.preventDefault();
            }
          }}
          className="max-h-[92dvh] gap-0 overflow-y-auto rounded-2xl bg-brand-cream p-0 text-brand-charcoal sm:max-w-2xl"
        >
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-brand-border bg-brand-cream p-4 sm:p-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-muted">
                {editingAddressId ? "Edit address" : "New address"}
              </p>
              <DialogTitle className="mt-1 text-xl font-bold">Where should we deliver?</DialogTitle>
              <DialogDescription>Keep your delivery details ready for checkout.</DialogDescription>
            </div>
            <button
              type="button"
              onClick={closeAddressForm}
              aria-label="Close address form"
              disabled={savingAddress}
              className="grid size-11 shrink-0 place-items-center rounded-full text-brand-forest"
            >
              <X size={20} />
            </button>
          </div>
          <form onSubmit={handleSubmit(saveAddress)} className="space-y-4 p-4 sm:p-6">
            <div className="rounded-2xl border border-brand-border bg-brand-cream p-4">
              <p className="mb-1 flex items-center gap-2 text-sm font-bold text-brand-charcoal">
                <Navigation size={16} className="text-brand-forest" /> Delivery Location
              </p>
              <p className="mb-4 text-sm text-brand-muted">
                Search or pin the exact place where this address should be delivered.
              </p>
              <LocationPicker
                key={editingAddressId ?? "new-address"}
                autoDetectLocation={!editingAddressId}
                value={
                  editingAddressId || (addressForm.latitude !== 0 && addressForm.longitude !== 0)
                    ? {
                        latitude: Number(addressForm.latitude),
                        longitude: Number(addressForm.longitude),
                      }
                    : null
                }
                onChange={(coordinates) => {
                  updateField("latitude", coordinates.latitude);
                  updateField("longitude", coordinates.longitude);
                  updateField("locationConfirmed", false);
                }}
                onConfirm={() => {
                  updateField("locationConfirmed", true);
                }}
              />
              {errors.locationConfirmed?.message && (
                <p role="alert" className="mt-2 text-sm font-medium text-destructive">
                  {errors.locationConfirmed.message}
                </p>
              )}
              {locationConfirmed && (
                <p className="mt-2 text-xs font-semibold text-brand-forest">Location confirmed.</p>
              )}
            </div>
            <h3 className="pt-1 text-base font-bold text-brand-charcoal">Address Details</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Address label" required error={errors.label?.message}>
                <Select value={addressForm.label} onValueChange={updateAddressLabel}>
                  <SelectTrigger className="h-11 w-full rounded-xl border-brand-border bg-white px-3 text-sm font-normal text-brand-charcoal data-[size=default]:h-11 data-placeholder:text-brand-muted focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/20">
                    <SelectValue placeholder="Choose a label" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    align="start"
                    sideOffset={4}
                    className="address-label-select-content w-[var(--radix-select-trigger-width)] border border-brand-border bg-white p-1 text-brand-charcoal shadow-lg"
                  >
                    <SelectItem
                      value="Home"
                      className="address-label-select-item min-h-11 rounded-lg px-3 py-2 text-sm font-normal"
                    >
                      <span className="address-label-select-text">Home</span>
                    </SelectItem>
                    <SelectItem
                      value="Work"
                      className="address-label-select-item min-h-11 rounded-lg px-3 py-2 text-sm font-normal"
                    >
                      <span className="address-label-select-text">Work</span>
                    </SelectItem>
                    <SelectItem
                      value="Other"
                      className="address-label-select-item min-h-11 rounded-lg px-3 py-2 text-sm font-normal"
                    >
                      <span className="address-label-select-text">Other</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {addressForm.label === "Other" && (
                <Field label="Custom address label" required error={errors.customLabel?.message}>
                  <Input
                    value={addressForm.customLabel}
                    onChange={(event) => updateField("customLabel", event.target.value)}
                    placeholder="Enter a label (e.g. Parents' Home)"
                    maxLength={40}
                  />
                </Field>
              )}
              <Field label="Recipient name" required error={errors.recipientName?.message}>
                <Input
                  value={addressForm.recipientName}
                  onChange={(event) => updateField("recipientName", event.target.value)}
                  placeholder="Full name"
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Recipient mobile" required error={errors.recipientMobile?.message}>
                <Input
                  value={addressForm.recipientMobile}
                  maxLength={10}
                  inputMode="numeric"
                  onChange={(event) =>
                    updateField("recipientMobile", event.target.value.replace(/\D/g, ""))
                  }
                  placeholder="10-digit mobile number"
                />
              </Field>
              <Field label="Pincode" required error={errors.pincode?.message}>
                <Input
                  value={addressForm.pincode}
                  maxLength={6}
                  inputMode="numeric"
                  onChange={(event) =>
                    updateField("pincode", event.target.value.replace(/\D/g, ""))
                  }
                  placeholder="6-digit pincode"
                />
              </Field>
            </div>
            <Field label="Address line 1" required error={errors.addressLine1?.message}>
              <Input
                value={addressForm.addressLine1}
                onChange={(event) => updateField("addressLine1", event.target.value)}
                placeholder="House no., building, street"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Address line 2" error={errors.addressLine2?.message}>
                <Input
                  value={addressForm.addressLine2}
                  onChange={(event) => updateField("addressLine2", event.target.value)}
                  placeholder="Area, apartment (optional)"
                />
              </Field>
              <Field label="Landmark" error={errors.landmark?.message}>
                <Input
                  value={addressForm.landmark}
                  onChange={(event) => updateField("landmark", event.target.value)}
                  placeholder="Nearby landmark (optional)"
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="City" required error={errors.city?.message}>
                <Input
                  value={addressForm.city}
                  onChange={(event) => updateField("city", event.target.value)}
                  placeholder="City"
                />
              </Field>
              <Field label="State" required error={errors.state?.message}>
                <Input
                  value={addressForm.state}
                  onChange={(event) => updateField("state", event.target.value)}
                  placeholder="State"
                />
              </Field>
            </div>
            <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-brand-charcoal">
              <Checkbox
                checked={Boolean(addressForm.isDefault)}
                onCheckedChange={(checked) => updateField("isDefault", checked === true)}
                className="h-5 w-5 border-brand-forest text-white data-[state=checked]:border-brand-forest data-[state=checked]:bg-brand-forest focus-visible:ring-2 focus-visible:ring-brand-forest/30 focus-visible:ring-offset-2"
              />{" "}
              Make this my default address
            </label>
            <div className="flex flex-col-reverse gap-3 border-t border-brand-border pt-5 sm:flex-row sm:justify-end">
              {!isValid && (
                <p className="mr-auto self-center text-xs text-brand-muted">
                  Complete the required fields and confirm a delivery location to save.
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={closeAddressForm}
                disabled={savingAddress}
              >
                Cancel
              </Button>
              <Button type="submit" variant="gold" disabled={savingAddress || !isValid}>
                {savingAddress && <Loader2 className="animate-spin" size={16} />}
                {savingAddress ? (
                  "Saving address..."
                ) : editingAddressId ? (
                  <>
                    <Check size={16} /> Update address
                  </>
                ) : (
                  <>
                    <Plus size={16} /> Save address
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
};

export default MyProfile;
