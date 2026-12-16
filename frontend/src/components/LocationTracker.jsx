import { useEffect } from 'react';
import { useLocationStore } from '../store/locationStore';
import { useAuthStore } from '../store/authStore';

export function LocationTracker() {
    const { trackMyLocation } = useLocationStore();
    const { role } = useAuthStore();

    useEffect(() => {
        // Only track for EMPLOYEES
        if (role !== 'EMPLOYEE') return;
        if (typeof window !== 'undefined' && !window.isSecureContext) return;
        if (!('geolocation' in navigator)) return;

        let intervalId = null;
        let permStatus = null;
        let cancelled = false;

        const track = () => {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    trackMyLocation({
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                        accuracy: position.coords.accuracy,
                        source: 'Browser'
                    });
                },
                (error) => {
                    if (error?.code !== 1) {
                        console.warn('Geolocation notice:', error?.message);
                    }
                },
                { enableHighAccuracy: true, maximumAge: 0, timeout: 18000 }
            );
        };

        const startBackgroundTracking = () => {
            if (cancelled || intervalId) return;
            track();
            intervalId = setInterval(track, 60000);
        };

        // Wait until geolocation permission is already 'granted' so background tracking
        // never steals or suppresses the permission prompt on Clock In.
        if (navigator.permissions && typeof navigator.permissions.query === 'function') {
            navigator.permissions.query({ name: 'geolocation' })
                .then((status) => {
                    if (cancelled) return;
                    permStatus = status;
                    if (status.state === 'granted') {
                        startBackgroundTracking();
                    }
                    status.onchange = () => {
                        if (status.state === 'granted') {
                            startBackgroundTracking();
                        } else if (intervalId) {
                            clearInterval(intervalId);
                            intervalId = null;
                        }
                    };
                })
                .catch(() => {
                    // Do not trigger unprompted background geolocation if permissions query fails
                });
        }

        return () => {
            cancelled = true;
            if (intervalId) clearInterval(intervalId);
            if (permStatus) permStatus.onchange = null;
        };
    }, [role, trackMyLocation]);

    return null; // This is a background tracker
}
