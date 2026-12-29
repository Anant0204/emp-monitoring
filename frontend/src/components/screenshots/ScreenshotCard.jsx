import React, { useState, useCallback, memo } from 'react';
import { Eye, EyeOff, Download, Trash2, Clock, Shield, Check, Video, Briefcase } from 'lucide-react';
import { cn, getImageUrl, getAppIcon } from './screenshotHelpers';


export const ScreenshotCard = memo(({ id, employeeId, employee, timestamp, image, isBlurred, app, productivity, onDelete, viewMode, onDownload, globalBlur, onView, onViewLive, project, task, team, category, type, onBlurToggle, isSelectionMode, isSelected, onToggleSelection }) => {
  const [localBlur, setLocalBlur] = useState(isBlurred);
  const effectiveBlur = globalBlur || localBlur;
  const dateObj = new Date(timestamp);
  const time = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

  const handleView = useCallback(() => {
    onView({ id, time, url: image, isBlurred, employee, localBlur, effectiveBlur, app, productivity });
  }, [onView, id, time, image, isBlurred, employee, localBlur, effectiveBlur, app, productivity]);

  const handleBlurToggle = useCallback(async (e) => {
    e.stopPropagation();
    setLocalBlur(prev => !prev);
    // Persist blur state to backend
    if (onBlurToggle) onBlurToggle(id);
  }, [id, onBlurToggle]);

  const handleDownloadClick = useCallback((e) => {
    e.stopPropagation();
    onDownload(image);
  }, [onDownload, image]);

  const handleLiveClick = useCallback((e) => {
    e.stopPropagation();
    // Trigger playback mode in parent
    if (onViewLive) onViewLive({ id: employeeId, name: employee, timestamp });
  }, [onViewLive, employeeId, employee, timestamp]);

  const handleDeleteClick = useCallback((e) => {
    e.stopPropagation();
    onDelete(id);
  }, [onDelete, id]);

  if (viewMode === 'list') {
    return (
      <div
        className={cn(
          "group flex items-center bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl sm:rounded-2xl border p-3 hover:shadow-warm-xs transition-all duration-200 cursor-pointer",
          isSelected ? "border-primary-500 bg-primary-50/30 dark:bg-primary-500/5 shadow-md shadow-primary-500/10" : "border-slate-200 dark:border-slate-800"
        )}
        onClick={isSelectionMode ? () => onToggleSelection(id) : handleView}
      >
        {isSelectionMode && (
          <div className="mr-3 flex-shrink-0">
            <div className={cn(
              "h-5 w-5 rounded-md border-2 flex items-center justify-center transition-all",
              isSelected ? "bg-primary-600 border-primary-600" : "border-slate-300 dark:border-slate-600 bg-transparent"
            )}>
              {isSelected && <Check size={14} className="text-white" strokeWidth={4} />}
            </div>
          </div>
        )}
        <div className="relative h-16 aspect-video rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-800 mr-4 border border-slate-100 dark:border-slate-700 flex-shrink-0">
          <img
            src={getImageUrl(image)}
            alt={time}
            loading="lazy"
            className={cn("h-full w-full object-cover transition-all", effectiveBlur && "blur-md scale-110")}
          />
          {effectiveBlur && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Shield size={10} className="text-white" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0 grid grid-cols-2 md:grid-cols-4 gap-4 items-center">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <div className="h-5 w-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[8px] font-bold text-slate-500 dark:text-slate-400">
                {employee ? employee.charAt(0) : 'A'}
              </div>
              <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 truncate">{employee}</h4>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black text-slate-400 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-100 dark:border-slate-700">{time}</span>
              <span className="text-[10px] font-bold text-slate-400">{dateStr}</span>
            </div>
          </div>
          <div>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block">{app}</span>
          </div>
          <div>
            <span className={cn(
              "text-[10px] font-bold px-2 py-1 rounded-md uppercase tracking-wider",
              productivity === 'productive' ? 'bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' :
                productivity === 'unproductive' ? 'bg-rose-100 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400' :
                  'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-400'
            )}>
              {productivity}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1 sm:gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity px-1 sm:px-2" onClick={e => e.stopPropagation()}>
          <button onClick={handleBlurToggle} className="p-2 sm:p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
            {localBlur ? <Eye size={16} /> : <EyeOff size={16} />}
          </button>
          <button onClick={handleLiveClick} className="p-2 sm:p-2 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg text-rose-400 hover:text-rose-500 transition-colors">
            <Video size={16} />
          </button>
          <button onClick={handleDownloadClick} className="p-2 sm:p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
            <Download size={16} />
          </button>
          {onDelete && (
            <>
              <div className="hidden sm:block h-4 w-[1px] bg-slate-100 dark:bg-slate-800 mx-1" />
              <button onClick={handleDeleteClick} className="p-2 sm:p-2 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg text-slate-400 hover:text-rose-500 transition-colors">
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const isProd = productivity?.toLowerCase() === 'productive';
  const isUnprod = productivity?.toLowerCase() === 'unproductive' || productivity?.toLowerCase() === 'idle';

  const borderClass = isSelected
    ? "border-primary-500 ring-2 ring-primary-500/20"
    : isProd
      ? "border-2 border-emerald-500/80 shadow-md shadow-emerald-500/5 hover:border-emerald-600"
      : isUnprod
        ? "border-2 border-rose-500/80 shadow-md shadow-rose-500/5 hover:border-rose-600"
        : "border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700";

  return (
    <div
      className={cn(
        "group relative bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl sm:rounded-2xl shadow-warm-xs hover:shadow-warm-sm transition-all duration-200 hover:-translate-y-0.5 overflow-hidden cursor-pointer",
        isSelected ? "border-primary-500 ring-2 ring-primary-500/20" : "",
        borderClass
      )}
      onClick={isSelectionMode ? () => onToggleSelection(id) : handleView}
    >
      {isSelectionMode && (
        <div className="absolute top-3 left-3 z-[45] animate-in zoom-in duration-200">
          <div className={cn(
            "h-6 w-6 rounded-lg border-2 flex items-center justify-center shadow-lg transition-all",
            isSelected ? "bg-primary-600 border-primary-600" : "bg-white/20 border-white/40 backdrop-blur-md"
          )}>
            {isSelected && <Check size={16} className="text-white" strokeWidth={4} />}
          </div>
        </div>
      )}

      {/* ── Top Header: App Name + Icon + 3-dots Menu (Insightful Image 3) ── */}
      <div className="p-2.5 px-3 flex items-center justify-between border-b border-[#E5DED2]/80 dark:border-[#384232]/80 bg-[#EEE8DD]/40 dark:bg-[#1E2419]/60">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm select-none">{getAppIcon(app || 'Desktop')}</span>
          <span className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">
            {app || 'Desktop Activity'}
          </span>
        </div>
        <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
          <span className={cn(
            "text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider",
            isProd ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400" :
              isUnprod ? "bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400" :
                "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
          )}>
            {productivity}
          </span>
          {onDelete && (
            <button
              onClick={handleDeleteClick}
              className="p-1 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded text-slate-400 hover:text-rose-500 transition-colors"
              title="Delete Screenshot"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="relative aspect-video w-full overflow-hidden bg-slate-50 dark:bg-slate-800">
        <img
          src={getImageUrl(image)}
          alt={`Screenshot at ${time}`}
          loading="lazy"
          className={cn(
            "h-full w-full object-cover transition-all duration-700",
            effectiveBlur ? "blur-xl scale-110 opacity-80" : "group-hover:scale-105"
          )}
        />
        {effectiveBlur && (
          <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-900/80 dark:bg-white/90 backdrop-blur-md rounded-full text-white dark:text-slate-900 shadow-lg">
              <Shield size={12} className="text-emerald-400" />
              <span className="text-[10px] font-black uppercase tracking-widest">Privacy Blur</span>
            </div>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/90 via-slate-900/40 to-transparent opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-3 sm:p-4">
          <div className="flex items-center justify-between translate-y-0 sm:translate-y-4 sm:group-hover:translate-y-0 transition-transform duration-300" onClick={e => e.stopPropagation()}>
            <div className="flex gap-2">
              <button
                onClick={handleLiveClick}
                className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg bg-rose-500 hover:bg-rose-600 text-white backdrop-blur-sm transition-colors"
                title="View Live"
              >
                <Video size={16} />
              </button>
              <button
                onClick={handleBlurToggle}
                className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm transition-colors"
                title={localBlur ? "Reveal" : "Blur"}
              >
                {localBlur ? <Eye size={16} /> : <EyeOff size={16} />}
              </button>
              <button
                onClick={handleDownloadClick}
                className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm transition-colors"
                title="Download"
              >
                <Download size={16} />
              </button>
            </div>
            {onDelete && (
              <button
                onClick={handleDeleteClick}
                className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg bg-red-500/80 hover:bg-red-500 text-white backdrop-blur-sm transition-colors"
                title="Delete"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
      {/* ── Bottom Footer: Time, Project, Employee, Department (Insightful Image 3) ── */}
      <div className="p-2.5 px-3 bg-[#FBF9F5] dark:bg-[#252B20] border-t border-[#E5DED2]/80 dark:border-[#384232]/80 text-[11px] flex flex-col gap-1">
        <div className="flex items-center justify-between text-slate-400 dark:text-slate-500 font-bold">
          <span className="flex items-center gap-1">
            <Clock size={11} /> {time}
          </span>
          <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400 truncate max-w-[130px]">
            <Briefcase size={11} /> {project || task || 'General Work'}
          </span>
        </div>
        <div className="flex items-center justify-between pt-1 border-t border-slate-50 dark:border-slate-800/50">
          <span className="font-black text-slate-700 dark:text-slate-200 truncate max-w-[130px]">
            {employee || 'Unknown'}
          </span>
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-100 dark:border-slate-700">
            {team || 'General'}
          </span>
        </div>
      </div>
    </div>
  );
});

            ScreenshotCard.displayName = 'ScreenshotCard';
