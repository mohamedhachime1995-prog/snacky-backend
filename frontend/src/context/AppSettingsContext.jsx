import { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "../lib/api";

const AppSettingsContext = createContext({
    logo_url: null,
    app_name: "Snacky",
    refresh: () => {},
});

export function AppSettingsProvider({ children }) {
    const [settings, setSettings] = useState({ logo_url: null, app_name: "Snacky" });

    const refresh = useCallback(async () => {
        try {
            const { data } = await api.get("/settings/app");
            setSettings({
                logo_url: data?.logo_url || null,
                app_name: data?.app_name || "Snacky",
            });
        } catch (e) {
            // silent fallback to defaults
        }
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    return (
        <AppSettingsContext.Provider value={{ ...settings, refresh }}>
            {children}
        </AppSettingsContext.Provider>
    );
}

export function useAppSettings() {
    return useContext(AppSettingsContext);
}

/**
 * Renders the app brand mark. Uses the uploaded logo image if available,
 * otherwise falls back to the default icon passed via the `fallback` prop.
 */
export function AppLogoMark({ fallback, sizeClass = "h-10 w-10", roundedClass = "rounded-2xl" }) {
    const { logo_url } = useAppSettings();
    const backend = process.env.REACT_APP_BACKEND_URL || "";
    const src = logo_url ? (logo_url.startsWith("http") ? logo_url : `${backend}${logo_url}`) : null;
    if (src) {
        return (
            <div className={`${sizeClass} ${roundedClass} overflow-hidden shadow-md bg-white flex items-center justify-center`}>
                <img
                    src={src}
                    alt="logo"
                    className="h-full w-full object-cover"
                    data-testid="app-logo-img"
                />
            </div>
        );
    }
    return fallback;
}
