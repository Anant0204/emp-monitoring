import React, { useState, useRef, useEffect, useMemo, memo } from 'react';
import { ChevronDown, RefreshCw, Monitor, Maximize } from 'lucide-react';
import { cn } from './screenshotHelpers';


// ─── Inline Live Screen Viewer Tab (Stream-Only, Never Saved) ─────────────────
export const LiveScreenTab = memo(({ employees = [], initialEmployeeId = '', socket }) => {
  const [selectedEmpId, setSelectedEmpId] = useState(() => {
    if (initialEmployeeId) return initialEmployeeId;
    const onlineFirst = employees.find(e => e.status === 'online' || e.status === 'idle');
    return onlineFirst?.id || employees[0]?.id || '';
  });
  const [streamStatus, setStreamStatus] = useState('IDLE'); // IDLE | CONNECTING | LIVE | OFFLINE | UNAVAILABLE
  const [reconnectTick, setReconnectTick] = useState(0);
  const videoRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (initialEmployeeId) {
      setSelectedEmpId(initialEmployeeId);
    }
  }, [initialEmployeeId]);

  const selectedEmployee = useMemo(
    () => employees.find(e => String(e.id) === String(selectedEmpId)) || null,
    [employees, selectedEmpId]
  );

  const isOnline = selectedEmployee?.status === 'online' || selectedEmployee?.status === 'idle';
  const selectedEmployeeId = selectedEmployee?.id;

  useEffect(() => {
    if (!socket || !selectedEmployeeId) {
      setStreamStatus('IDLE');
      return;
    }

    if (!isOnline) {
      setStreamStatus('OFFLINE');
      if (videoRef.current) videoRef.current.srcObject = null;
      return;
    }

    setStreamStatus('CONNECTING');
    let isEstablished = false;
    let senderSocketId = null;
    let remoteDescSet = false;
    const pendingCandidates = [];

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    const timeout = setTimeout(() => {
      if (!isEstablished) setStreamStatus('UNAVAILABLE');
    }, 15000);

    pc.ontrack = (event) => {
      isEstablished = true;
      clearTimeout(timeout);
      if (videoRef.current) {
        videoRef.current.srcObject = event.streams[0];
      }
      setStreamStatus('LIVE');
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        setStreamStatus('LIVE');
      } else if (pc.iceConnectionState === 'disconnected') {
        setStreamStatus('CONNECTING');
      } else if (pc.iceConnectionState === 'failed') {
        setStreamStatus('UNAVAILABLE');
      }
    };

    const handleOffer = async ({ employeeId, offer, fromId }) => {
      if (String(employeeId) !== String(selectedEmployeeId)) return;
      senderSocketId = fromId;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        remoteDescSet = true;
        while (pendingCandidates.length > 0) {
          const c = pendingCandidates.shift();
          try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) {}
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('live:answer', { employeeId: selectedEmployeeId, answer, targetId: fromId });
      } catch (err) {
        console.error('[LiveScreenTab] Offer handling failed:', err);
      }
    };

    const handleCandidate = async ({ employeeId, candidate }) => {
      if (employeeId && String(employeeId) !== String(selectedEmployeeId)) return;
      if (!remoteDescSet) {
        pendingCandidates.push(candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('[LiveScreenTab] Candidate failed:', err);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && senderSocketId) {
        socket.emit('live:candidate', {
          targetId: senderSocketId,
          candidate: event.candidate,
          forEmployeeId: selectedEmployeeId
        });
      }
    };

    socket.on('live:offer', handleOffer);
    socket.on('live:candidate', handleCandidate);
    socket.emit('live:request', { employeeId: selectedEmployeeId });

    return () => {
      clearTimeout(timeout);
      socket.off('live:offer', handleOffer);
      socket.off('live:candidate', handleCandidate);
      socket.emit('live:stop', { employeeId: selectedEmployeeId });
      pc.close();
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [socket, selectedEmployeeId, isOnline, reconnectTick]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FBF9F5] dark:bg-[#252B20] p-4 sm:p-5 rounded-2xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <select
              value={selectedEmpId}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              className="appearance-none pl-3.5 pr-9 py-2.5 bg-[#EEE8DD] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer outline-none focus:border-[#B9955B]"
            >
              {employees.length === 0 && <option value="">No Employees Available</option>}
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>
                  {(emp.name || emp.fullName)} — {(emp.status === 'online' || emp.status === 'idle') ? 'ONLINE' : 'OFFLINE'}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777367] pointer-events-none" />
          </div>

          <span className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold uppercase tracking-wider border",
            streamStatus === 'LIVE'
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
              : streamStatus === 'CONNECTING'
                ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30"
                : "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-400/30"
          )}>
            <span className={cn("h-2 w-2 rounded-full", streamStatus === 'LIVE' ? "bg-emerald-500 animate-pulse" : streamStatus === 'CONNECTING' ? "bg-amber-500 animate-pulse" : "bg-slate-400")} />
            {streamStatus === 'LIVE' ? 'Live Streaming' : streamStatus === 'CONNECTING' ? 'Connecting...' : streamStatus === 'OFFLINE' ? 'Employee Offline' : streamStatus === 'UNAVAILABLE' ? 'Agent Not Responding' : 'Idle'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7] hidden sm:inline">
            View-only stream (not saved)
          </span>
          <button
            onClick={() => setReconnectTick(t => t + 1)}
            disabled={!selectedEmployee || !isOnline}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#30382B] hover:bg-[#3C4536] disabled:opacity-50 text-[#FDFBF7] text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw size={14} className={cn(streamStatus === 'CONNECTING' && "animate-spin")} />
            <span>Reconnect</span>
          </button>
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-[#EEE8DD] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition cursor-pointer"
            title="Toggle Fullscreen"
          >
            <Maximize size={15} />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative aspect-video w-full bg-slate-950 rounded-2xl overflow-hidden border border-[#D6CDBC] dark:border-[#384232] shadow-lg flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={cn("w-full h-full object-contain transition-opacity duration-300", streamStatus === 'LIVE' ? "opacity-100" : "opacity-0")}
        />
        {streamStatus !== 'LIVE' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
            <Monitor className="h-14 w-14 text-slate-600 mb-3" />
            <p className="text-sm font-bold text-slate-300">
              {streamStatus === 'CONNECTING'
                ? `Connecting to ${selectedEmployee?.name || selectedEmployee?.fullName || 'employee'}'s screen...`
                : streamStatus === 'OFFLINE'
                  ? `${selectedEmployee?.name || selectedEmployee?.fullName || 'Employee'} is currently offline.`
                  : streamStatus === 'UNAVAILABLE'
                    ? 'Live stream unavailable. Make sure the latest desktop agent is running on this employee’s PC.'
                    : 'Select an online employee to view their live screen.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
});
