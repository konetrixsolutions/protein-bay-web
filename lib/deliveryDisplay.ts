export const formatDeliveryTime = (time: string | null | undefined) => {
  if (!time) return "";
  const [hourText, minute = "00"] = time.split(":");
  const hour = Number(hourText);
  if (!Number.isFinite(hour)) return time;
  return `${String(hour % 12 || 12).padStart(2, "0")}:${minute} ${hour >= 12 ? "PM" : "AM"}`;
};

export const formatDeliveryRange = (
  start: string | null | undefined,
  end: string | null | undefined,
) =>
  start && end
    ? `${formatDeliveryTime(start)} ${String.fromCharCode(8211)} ${formatDeliveryTime(end)}`
    : "";
export const formatOrderNumber = (orderNumber: string) => orderNumber.split("-").join("-");
