"use client";

import dynamic from "next/dynamic";

// Leaflet touches `window`, so maps only render in the browser.
const loading = () => <div className="h-full w-full animate-pulse bg-line" />;

export const CommuteMap = dynamic(() => import("./CommuteMapInner"), { ssr: false, loading });
export const PinPicker = dynamic(() => import("./PinPickerInner"), { ssr: false, loading });
