import { createContext, useContext, useEffect, useState } from "react";
import api from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null); // null = checking, false = guest, object = user
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const { data } = await api.get("/auth/me");
                if (active) setUser(data);
            } catch {
                if (active) setUser(false);
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    const login = async (email, password) => {
        const { data } = await api.post("/auth/login", {
            email: email.trim(),
            password: password
        });
        localStorage.setItem("snacky_token", data.token);
        setUser(data.user);
        return data.user;
    };

    const register = async (payload) => {
        const trimmedPayload = {
            ...payload,
            email: payload.email?.trim(),
            name: payload.name?.trim(),
            phone: payload.phone?.trim(),
        };
        const { data } = await api.post("/auth/register", trimmedPayload);
        localStorage.setItem("snacky_token", data.token);
        setUser(data.user);
        return data.user;
    };

    const logout = async () => {
        try {
            await api.post("/auth/logout");
        } catch {}
        localStorage.removeItem("snacky_token");
        setUser(false);
    };

    return (
        <AuthContext.Provider value={{ user, loading, login, register, logout }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used within AuthProvider");
    return ctx;
}
