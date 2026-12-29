import React, { useState, useRef, useEffect, useMemo, memo } from 'react';
import { X, Monitor } from 'lucide-react';
import { useRealTime } from '../../hooks/RealTimeContext';
import { cn, getImageUrl } from './screenshotHelpers';


// ─── Live Stream Viewer Component ───────────────────────────────────────────
export const LiveStreamModal = memo(({ isOpen, onClose, employee, socket }) => {
  const { employees: contextEmployees } = useRealTime();
  const videoRef = useRef(null);
  const pcRef = useRef(null);
  const senderSocketIdRef = useRef(null);
  // Proactive status check
  const isEmployeeOnline = useMemo(() => {
    if (!employee || !contextEmployees) return false;
    const emp = contextEmployees.find(e => e.id === employee.id);
    return emp?.status === 'online' || emp?.status === 'idle';
  }, [employee, contextEmployees]);

  const [status, setStatus] = useState(isEmployeeOnline ? 'LIVE' : 'OFFLINE');
  const targetEmployeeId = employee?.id;

  useEffect(() => {
    if (!isOpen || !socket || !targetEmployeeId) return;

    // Set initial status based on online state
    if (!isEmployeeOnline) {
      setStatus('OFFLINE');
    } else {
      setStatus('LIVE');
    }

    let isEstablished = false;
    let remoteDescSet = false;
    const pendingCandidates = [];
    const timeout = setTimeout(() => {
      if (!isEstablished) setStatus('Offline or Not Sharing');
    }, 15000);

    console.log('[WebRTC] Starting receiver for:', employee?.name);
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
    pcRef.current = pc;

    pc.ontrack = (event) => {
      console.log('[WebRTC] Received track');
      isEstablished = true;
      clearTimeout(timeout);
      if (videoRef.current) {
        videoRef.current.srcObject = event.streams[0];
        setStatus('LIVE');
      }
    };

    const handleOffer = async ({ employeeId, offer, fromId }) => {
      if (employeeId !== targetEmployeeId) return;
      console.log('[WebRTC] Received offer from:', fromId);
      senderSocketIdRef.current = fromId;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        remoteDescSet = true;
        while (pendingCandidates.length > 0) {
          const c = pendingCandidates.shift();
          try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) {}
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('live:answer', { employeeId, answer, targetId: fromId });
      } catch (err) {
        console.error('[WebRTC] Offer handling failed:', err);
      }
    };

    const handleCandidate = async ({ employeeId, candidate }) => {
      if (employeeId !== targetEmployeeId) return;
      if (!remoteDescSet) {
        pendingCandidates.push(candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('[WebRTC] Candidate handling failed:', err);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && senderSocketIdRef.current) {
        socket.emit('live:candidate', {
          targetId: senderSocketIdRef.current,
          candidate: event.candidate,
          forEmployeeId: targetEmployeeId
        });
      }
    };

    socket.on('live:offer', handleOffer);
    socket.on('live:candidate', handleCandidate);

    // Initial request
    socket.emit('live:request', { employeeId: targetEmployeeId });

    return () => {
      clearTimeout(timeout);
      socket.off('live:offer', handleOffer);
      socket.off('live:candidate', handleCandidate);
      socket.emit('live:stop', { employeeId: targetEmployeeId });
      pc.close();
      pcRef.current = null;
    };
  }, [isOpen, socket, targetEmployeeId, isEmployeeOnline]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-fade-in">
      <div className="bg-slate-900 rounded-[2.5rem] overflow-hidden border border-white/10 w-full max-w-5xl shadow-2xl relative animate-scale-in">
        <div className="absolute top-6 left-6 right-6 flex justify-between items-center z-10">
          <div className="flex items-center gap-4 bg-black/40 backdrop-blur-xl px-4 py-2 rounded-2xl border border-white/10">
            <div className={cn("h-2 w-2 rounded-full", status === 'Live' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500')} />
            <span className="text-white text-xs font-black uppercase tracking-widest">{status}</span>
            <div className="h-4 w-[1px] bg-white/20 mx-1" />
            <span className="text-white/70 text-xs font-bold">{employee.name}</span>
          </div>
          <button onClick={onClose} className="h-10 w-10 bg-white/10 hover:bg-white/20 text-white rounded-xl flex items-center justify-center transition-all">
            <X size={20} />
          </button>
        </div>
        <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
          <video ref={videoRef} autoPlay playsInline className={cn("w-full h-full object-contain z-10 relative", status === 'LIVE' ? 'opacity-100' : 'opacity-0')} />
          {/* Fallback to latest screenshot if online and no stream yet */}
          {isEmployeeOnline && (
            <img
              src={getImageUrl(contextEmployees.find(e => e.id === employee.id)?.screenshotUrl || employee.screenshotUrl)}
              className="absolute inset-0 w-full h-full object-contain opacity-50 blur-sm"
              alt="Preview"
            />
          )}
        </div>
        {status !== 'LIVE' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <Monitor className="h-12 w-12 text-slate-700 mx-auto mb-4 animate-pulse" />
              <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">{status}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
