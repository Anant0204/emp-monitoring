/**
 * One-shot GPS coordinate capture for Clock In and Clock Out.
 * - Verifies secure context (HTTPS or localhost)
 * - Checks browser geolocation permission state (granted | denied | prompt | unknown)
 * - Always calls navigator.geolocation.getCurrentPosition() when supported & secure
 * - Uses enableHighAccuracy: true, maximumAge: 0, timeout: 20000ms
 * - Never returns cached, previous, default, IP-derived, or fake coordinates
 * - Never throws so attendance Clock In / Clock Out is never blocked
 */
export async function captureCurrentPosition(timeoutMs = 20000) {
    const isSecure = typeof window === 'undefined' ? true : Boolean(window.isSecureContext);

    if (!isSecure) {
        return {
            latitude: null,
            longitude: null,
            accuracy: null,
            locationTimestamp: null,
            locationStatus: 'INSECURE_CONTEXT',
            permissionState: 'denied',
            isSecureContext: false,
        };
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
        return {
            latitude: null,
            longitude: null,
            accuracy: null,
            locationTimestamp: null,
            locationStatus: 'LOCATION_UNAVAILABLE',
            permissionState: 'unavailable',
            isSecureContext: true,
        };
    }

    let permissionState = 'unknown';
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        try {
            const status = await navigator.permissions.query({ name: 'geolocation' });
            if (status?.state) {
                permissionState = status.state; // 'granted' | 'denied' | 'prompt'
            }
        } catch {
            // Permissions API unavailable or blocked; proceed with getCurrentPosition
        }
    }

    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude, accuracy } = position.coords || {};
                if (
                    typeof latitude === 'number' &&
                    typeof longitude === 'number' &&
                    Number.isFinite(latitude) &&
                    Number.isFinite(longitude)
                ) {
                    resolve({
                        latitude,
                        longitude,
                        accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : null,
                        locationTimestamp: new Date(position.timestamp || Date.now()).toISOString(),
                        locationStatus: 'CAPTURED',
                        permissionState: 'granted',
                        isSecureContext: true,
                    });
                } else {
                    resolve({
                        latitude: null,
                        longitude: null,
                        accuracy: null,
                        locationTimestamp: null,
                        locationStatus: 'LOCATION_UNAVAILABLE',
                        permissionState,
                        isSecureContext: true,
                    });
                }
            },
            (error) => {
                let locationStatus = 'LOCATION_UNAVAILABLE';
                let resolvedPerm = permissionState;
                if (error?.code === 1) {
                    locationStatus = 'PERMISSION_DENIED';
                    resolvedPerm = 'denied';
                } else if (error?.code === 3) {
                    locationStatus = 'TIMEOUT';
                }

                resolve({
                    latitude: null,
                    longitude: null,
                    accuracy: null,
                    locationTimestamp: null,
                    locationStatus,
                    permissionState: resolvedPerm,
                    isSecureContext: true,
                });
            },
            {
                enableHighAccuracy: true,
                timeout: timeoutMs,
                maximumAge: 0,
            }
        );
    });
}
