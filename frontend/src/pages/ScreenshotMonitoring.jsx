import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Grid, Filter, SlidersHorizontal, Calendar, Download, Trash2, ChevronDown, Search, X, Settings, Shield, Camera, RefreshCw, ChevronLeft, ChevronRight, Check, Monitor, CheckSquare, Video, Square, Loader2 } from 'lucide-react';
import { useRealTime } from '../hooks/RealTimeContext';
import { useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import screenshotService from '../services/screenshotService';
import videoService from '../services/videoService';
import { useScreenRecordingStore, formatRecordingTimer } from '../store/screenRecordingStore';
import { toast } from '../utils/toastManager';
import { API_BASE_URL } from '../config/api';
import { cn, getImageUrl, appsList, tasksList, screenshotTypesList, productivityTypesList, categoryList } from '../components/screenshots/screenshotHelpers';
import { LiveScreenTab } from '../components/screenshots/LiveScreenTab';
import { LiveStreamModal } from '../components/screenshots/LiveStreamModal';
import { VideoPlaybackModal } from '../components/screenshots/VideoPlaybackModal';
import { ScreenshotCard } from '../components/screenshots/ScreenshotCard';
import { GenericSelectionModal, DeleteConfirmationModal } from '../components/screenshots/SelectionModals';


            export function ScreenshotMonitoring() {
    const {user, role} = useAuthStore();
            const [searchParams, setSearchParams] = useSearchParams();
            const employeeParam = searchParams.get('employee');
            const {socket, employees: contextEmployees, teams: contextTeams, projects: contextProjects, screenshots: contextScreenshots, deleteScreenshot, addNotification } = useRealTime();

            // Live Monitoring State
            const [viewingLiveEmployee, setViewingLiveEmployee] = useState(null);

            const handleStartPlayback = useCallback(({id, name, timestamp}) => {
              // 1. Set the employee filter
              setSelectedFilters(prev => ({
                ...prev,
                employees: [id]
              }));

            // 2. Set the date for that screenshot
            if (timestamp) {
              setTimelineDate(new Date(timestamp));
    }

            // 3. Start playing at the correct moment
            setIsPlaying(true);

    // Find the index of the clicked screenshot in the list
    if (timestamp && activePlaybackList.length > 0) {
        const targetTime = new Date(timestamp).getTime();
            // Find closest match or exact match
            let bestIndex = 0;
            let minDiff = Infinity;
        
        activePlaybackList.forEach((s, idx) => {
            const sTime = new Date(s.capturedAt || s.timestamp).getTime();
            const diff = Math.abs(sTime - targetTime);
            if (diff < minDiff) {
              minDiff = diff;
            bestIndex = idx;
            }
        });
            setPlaybackIndex(bestIndex);
    } else {
              setPlaybackIndex(0);
    }

            // Add notification
            if (addNotification) addNotification('Playback Started', `Reviewing activity for ${name}`, 'info');
  }, [addNotification]);
            const [backendScreenshots, setBackendScreenshots] = useState([]);
            const [videoRecordings, setVideoRecordings] = useState([]);
            const [loadingVideos, setLoadingVideos] = useState(false);
            const [activeMainTab, setActiveMainTab] = useState('screenshots'); // 'screenshots' | 'videos'
            const [videoEmployeeFilter, setVideoEmployeeFilter] = useState(employeeParam || 'All');
            const [videoDateFilter, setVideoDateFilter] = useState('');
            const [videoSearchQuery, setVideoSearchQuery] = useState('');
            const [activePlaybackVideo, setActivePlaybackVideo] = useState(null);
            const [activeVideoPlaylist, setActiveVideoPlaylist] = useState([]);
            const [activeVideoIndex, setActiveVideoIndex] = useState(0);
            const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

    const fetchVideos = useCallback(async () => {
        try {
              setLoadingVideos(true);
            const params = {limit: 100 };
            if (videoEmployeeFilter && videoEmployeeFilter !== 'All') {
              params.employeeId = videoEmployeeFilter;
            }
            if (videoDateFilter) {
              params.date = videoDateFilter;
            }
            const res = await videoService.getVideos(params);
            if (res.success && res.data) {
              setVideoRecordings(Array.isArray(res.data) ? res.data : []);
            }
        } catch (err) {
              console.error('[ScreenshotMonitoring] Failed to fetch video recordings:', err);
        } finally {
              setLoadingVideos(false);
        }
    }, [videoEmployeeFilter, videoDateFilter]);

    useEffect(() => {
              fetchVideos();
    }, [fetchVideos]);

    // Listen for real-time video recordings added or deleted via socket
    useEffect(() => {
        if (!socket) return;
        const handleNewVideo = (newVid) => {
            setVideoRecordings(prev => {
                if (prev.some(v => v.id === newVid.id)) return prev;
                return [newVid, ...prev];
            });
        };
        const handleDeletedVideo = ({ id }) => {
            setVideoRecordings(prev => prev.filter(v => v.id !== id));
        };
        socket.on('video:new', handleNewVideo);
        socket.on('video:deleted', handleDeletedVideo);
        return () => {
            socket.off('video:new', handleNewVideo);
            socket.off('video:deleted', handleDeletedVideo);
        };
    }, [socket]);

    const handleOpenVideoPlayback = useCallback((video) => {
        const empChunks = videoRecordings
            .filter(v => v.employeeId === video.employeeId)
            .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        
        const playlist = empChunks.length > 0 ? empChunks : [video];
        const idx = playlist.findIndex(v => v.id === video.id);

            setActiveVideoPlaylist(playlist);
        setActiveVideoIndex(idx >= 0 ? idx : 0);
            setActivePlaybackVideo(video);
            setIsVideoModalOpen(true);
    }, [videoRecordings]);

    const handleDeleteVideo = useCallback(async (videoId) => {
        try {
            const res = await videoService.deleteVideo(videoId);
            if (res.success) {
              toast.success('Video recording deleted successfully');
                setVideoRecordings(prev => prev.filter(v => v.id !== videoId));
            if (isVideoModalOpen && activePlaybackVideo?.id === videoId) {
              setIsVideoModalOpen(false);
            setActivePlaybackVideo(null);
                }
            }
        } catch (err) {
              console.error('Failed to delete video:', err);
            toast.error(err.response?.data?.message || 'Failed to delete video');
        }
    }, [isVideoModalOpen, activePlaybackVideo]);

    // Global Screen Recording State & Handlers (Persists across all route changes)
    const { 
        isRecording: isRecordingVideo, 
        recordingSeconds, 
        isUploading: isUploadingVideo, 
        startRecording: globalStartRecording, 
        stopRecording: globalStopRecording 
    } = useScreenRecordingStore();

    const handleStartScreenRecording = () => {
        const targetEmpId = (videoEmployeeFilter && videoEmployeeFilter !== 'All') ? videoEmployeeFilter : null;
        globalStartRecording(targetEmpId);
    };

    const handleStopScreenRecording = () => {
        globalStopRecording();
    };

    // Auto-refresh videos gallery whenever a recording finishes saving
    useEffect(() => {
        const handleVideoSaved = () => {
            fetchVideos();
        };
        window.addEventListener('video-recording-saved', handleVideoSaved);
        return () => window.removeEventListener('video-recording-saved', handleVideoSaved);
    }, [fetchVideos]);

  // Sync context screenshots (newly arrived via socket) to local state
  useEffect(() => {
    if (contextScreenshots && contextScreenshots.length > 0) {
              setBackendScreenshots(prev => {
                const newOnes = contextScreenshots.filter(cs => !prev.some(ps => ps.id === cs.id));
                if (newOnes.length === 0) return prev;
                return [...newOnes, ...prev];
              });
    }
  }, [contextScreenshots]);
            const [loadingScreenshots, setLoadingScreenshots] = useState(true);
            const [loadingMore, setLoadingMore] = useState(false);
            const [isLoadingArchive, setIsLoadingArchive] = useState(false);
            const [page, setPage] = useState(0);
            const [hasMore, setHasMore] = useState(true);
            const limit = 20;


  // Derived employee list from real backend data
  const employeesList = useMemo(() =>
    contextEmployees.filter(e => !e.isSeed).map(e => ({id: e.id, name: e.name || e.fullName })),
            [contextEmployees]
            );

  // Derived teams list from real backend data
  const teamsList = useMemo(() =>
    contextTeams.filter(t => !t.isSeed).map(t => ({id: t.id, name: t.name })),
            [contextTeams]
            );

  // Derived projects list from real backend data
  const projectsList = useMemo(() =>
    contextProjects.map(p => ({id: p.id, name: p.name })),
            [contextProjects]
            );

            // State for new controls
            const [randomScreenshots, setRandomScreenshots] = useState(true);
            const [globalBlur, setGlobalBlur] = useState(false);
            const [frequency, setFrequency] = useState('10m');
            const [captureRule, setCaptureRule] = useState('All Apps');
            const [excludeSensitive, setExcludeSensitive] = useState(true);
            const [selectedEmployee, setSelectedEmployee] = useState('All');
            const [isLoadingSettings, setIsLoadingSettings] = useState(false);

  // Fetch Screenshot Settings
  const fetchSettings = useCallback(async () => {
    try {
      const res = await screenshotService.getSettings();
            if (res.success && res.data) {
              setRandomScreenshots(res.data.randomShifts);
            setExcludeSensitive(res.data.excludeAdmin);
            setGlobalBlur(res.data.globalBlur);
            setFrequency(`${res.data.frequency}m`);
      }
    } catch (err) {
              console.error('Failed to fetch settings:', err);
    }
  }, []);

  const updateSetting = async (key, value) => {
    try {
      // Map local state keys to backend schema keys
      const backendKeyMap = {
              randomScreenshots: 'randomShifts',
            excludeSensitive: 'excludeAdmin',
            globalBlur: 'globalBlur',
            frequency: 'frequency'
      };

            const backendKey = backendKeyMap[key] || key;
            let finalValue = value;
      
            // Handle frequency conversion (e.g., '10m' -> 10)
            if (key === 'frequency') {
              finalValue = parseInt(value) || 5;
      }

            await screenshotService.updateSettings({[backendKey]: finalValue });
            if (addNotification) addNotification('Success', 'Setting updated', 'success');
    } catch (err) {
              console.error('Failed to update setting:', err);
    }
  };

            // View & Filter State
            const [viewMode, setViewMode] = useState('grid');
            const [timelineDate, setTimelineDate] = useState(new Date());
            const [isAllHistory, setIsAllHistory] = useState(true); // Permanent retention: default to all history so screenshots from previous days are never hidden
            const [showCalendar, setShowCalendar] = useState(false);
            const [viewDate, setViewDate] = useState(new Date());
            const [isPlaying, setIsPlaying] = useState(false);
            const [playbackIndex, setPlaybackIndex] = useState(0);
            const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false);
            const [employeeSearchQuery, setEmployeeSearchQuery] = useState('');
            const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
            const [activeFilter, setActiveFilter] = useState('All');

            // UI states
            const [selectedPreset, setSelectedPreset] = useState('All Time');
            const [sortOrder, setSortOrder] = useState('newest');
            const [searchQuery, setSearchQuery] = useState('');

            // Calendar specific states
            const [showCalendarDropdown, setShowCalendarDropdown] = useState(false);
            const calendarRef = useRef(null);

            // Loading state for fetching data
            const [isDataFetching, setIsDataFetching] = useState(false);

  const isToday = useMemo(() => {
    const today = new Date();
            return timelineDate.getDate() === today.getDate() &&
            timelineDate.getMonth() === today.getMonth() &&
            timelineDate.getFullYear() === today.getFullYear();
  }, [timelineDate]);

            // Add Filter specific states
            const [showAddFilterDropdown, setShowAddFilterDropdown] = useState(false);
            const filterRef = useRef(null);

            // Generic Filter Modal State
            const [activeFilterModal, setActiveFilterModal] = useState(null); // 'employees', 'teams', 'projects', etc.

            // Selected Filters State (Stores IDs)
            const [selectedFilters, setSelectedFilters] = useState({
              employees: employeeParam ? [employeeParam] : [],
            teams: [],
            projects: [],
            apps: [],
            tasks: [],
            screenshotTypes: [],
            productivityTypes: [],
            category: []
  });

  // Sync URL ?employee= query param with selectedFilters and video filter
  useEffect(() => {
    if (employeeParam) {
      setSelectedFilters(prev => {
        if (prev.employees.length === 1 && prev.employees[0] === employeeParam) return prev;
        return { ...prev, employees: [employeeParam] };
      });
      setVideoEmployeeFilter(employeeParam);
    }
  }, [employeeParam]);

  // Unified fetcher for both live and historical screenshots
  const fetchScreenshots = useCallback(async (pageNum = 0, isPolling = false) => {
    if (!isPolling) {
      if (pageNum > 0) setLoadingMore(true);
      else setLoadingScreenshots(true);
    }
    try {
      const params = {
        limit,
        offset: pageNum * limit
      };
      if (!isAllHistory) {
        params.date = timelineDate.toLocaleDateString('en-CA'); // Reliable YYYY-MM-DD
      }

      // If specific employees are filtered, pass the first one (backend currently supports single employeeId in query)
      if (selectedFilters.employees.length > 0) {
        params.employeeId = selectedFilters.employees[0];
      }

      // Add productivity filter for "Idle" quick filter
      if (activeFilter === 'Idle') {
        params.productivity = 'UNPRODUCTIVE';
      }

      const res = await screenshotService.getScreenshots(params);
      if (res.success && res.data) {
        if (res.data.length < limit) {
          setHasMore(false);
        } else {
          setHasMore(true);
        }
        
        setBackendScreenshots(prev => {
          if (pageNum === 0) {
             // For page 0, we want to reconcile new records without losing existing ones if polling
             const newOnes = res.data.filter(rd => !prev.some(p => p.id === rd.id));
            // If date changed, we should probably just return res.data, but this logic is mostly for polling
            return isPolling ? [...newOnes, ...prev] : res.data;
          }
          const existingIds = new Set(prev.map(p => p.id));
          return [...prev, ...res.data.filter(rd => !existingIds.has(rd.id))];
        });
      }
    } catch (err) {
      console.error('Failed to fetch screenshots:', err);
    } finally {
      if (!isPolling) {
        setLoadingScreenshots(false);
        setLoadingMore(false);
      }
    }
  }, [limit, timelineDate, isAllHistory, selectedFilters, activeFilter]); // Correctly depend on filters and quick filters

  // Handle date or filter changes
  useEffect(() => {
    setPage(0);
    fetchScreenshots(0);
  }, [timelineDate, isAllHistory, selectedFilters.employees, activeFilter]);

  useEffect(() => {
              fetchSettings();
    // Periodic refresh for live updates
    const interval = setInterval(() => fetchScreenshots(0, true), 30000);
    return () => clearInterval(interval);
  }, [fetchScreenshots, fetchSettings]);


            // Deletion Modal State
            const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
            const [screenshotToDelete, setScreenshotToDelete] = useState(null);

            // Video Deletion Modal State
            const [isVideoDeleteModalOpen, setIsVideoDeleteModalOpen] = useState(false);
            const [videoToDelete, setVideoToDelete] = useState(null);
            const [isDeletingVideo, setIsDeletingVideo] = useState(false);

            // Bulk Deletion Modal State
            const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

            // Selection Mode State
            const [isSelectionMode, setIsSelectionMode] = useState(false);
            const [selectedIds, setSelectedIds] = useState([]);
            const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const toggleSelectionMode = () => {
              setIsSelectionMode(!isSelectionMode);
            setSelectedIds([]);
  };

  const onToggleSelection = (id) => {
              setSelectedIds(prev =>
                prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
              );
  };

  const handleSelectAllScreenshots = () => {
              setSelectedIds(filteredScreenshots.map(s => s.id));
  };

  const handleConfirmDeleteVideo = useCallback(async () => {
    if (!videoToDelete) return;
    setIsDeletingVideo(true);
    try {
      await handleDeleteVideo(videoToDelete);
      setIsVideoDeleteModalOpen(false);
      setVideoToDelete(null);
    } finally {
      setIsDeletingVideo(false);
    }
  }, [handleDeleteVideo, videoToDelete]);

  const handleConfirmBulkDelete = async () => {
    if (selectedIds.length === 0) return;

    setIsBulkDeleting(true);
    try {
      const res = await screenshotService.bulkDelete(selectedIds);
      if (res.success) {
        setBackendScreenshots(prev => prev.filter(s => !selectedIds.includes(s.id)));
        setSelectedIds([]);
        setIsSelectionMode(false);
        setIsBulkDeleteModalOpen(false);
        if (addNotification) addNotification('Success', `${res.message}`, 'success');
      }
    } catch (err) {
      console.error('Bulk delete failed:', err);
      if (addNotification) addNotification('Error', 'Bulk delete failed', 'error');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Outside click handlers
  useEffect(() => {
              function handleClickOutside(event) {
                if (calendarRef.current && !calendarRef.current.contains(event.target)) {
                  setShowCalendarDropdown(false);
                }
                if (filterRef.current && !filterRef.current.contains(event.target)) {
                  setShowAddFilterDropdown(false);
                }
              }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

            const [showAddFilter, setShowAddFilter] = useState(false);
            const [selectedFilterCategory, setSelectedFilterCategory] = useState(null);
            const [selectedFilterValue, setSelectedFilterValue] = useState('');

  // Use backend screenshots as the primary source
  const localScreenshots = useMemo(() => {
              let filtered = backendScreenshots;

    // Only show real screenshots from DB/uploads/Cloudinary/blobs (no mock picsum data)
    filtered = filtered.filter(s =>
      s.imageUrl &&
      !s.imageUrl.includes('picsum.photos') &&
      (
        s.imageUrl.startsWith('/uploads') ||
        s.imageUrl.startsWith('blob:') ||
        s.imageUrl.startsWith('data:image/') ||
        s.imageUrl.startsWith('https://') ||
        s.imageUrl.startsWith('http://')
      )
    );

    return filtered.map(s => ({
              ...s,
              id: s.id,
            employee: s.employee?.fullName || s.employee || 'Unknown',
            employeeRole: (s.employee?.role || '').toUpperCase(),
            team: s.employee?.team?.name || 'General',
            project: s.project || s.employee?.tasks?.[0]?.project?.name || '',
            task: s.task || s.employee?.tasks?.[0]?.name || '',
            image: s.imageUrl?.startsWith('/') ? `${API_BASE_URL.replace(/\/api\/?$/, '')}${s.imageUrl}` : s.imageUrl,
            timestamp: s.capturedAt || s.createdAt,
            time: new Date(s.capturedAt || s.createdAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit' }),
            productivity: (s.productivity || 'NEUTRAL').toLowerCase() === 'unproductive' ? 'idle' : (s.productivity || 'NEUTRAL').toLowerCase(),
            isBlurred: s.blurred || false,
            type: 'automatic',
    }));
  }, [backendScreenshots]);

  const setLocalScreenshots = () => { }; // No-op — we'll reload from backend

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(employeeSearchQuery), 300);
    return () => clearTimeout(timer);
  }, [employeeSearchQuery]);

            // Functional states for modals
            const [showRestrictedApps, setShowRestrictedApps] = useState(false);
            const [showCaptureRules, setShowCaptureRules] = useState(false);
            const [restrictedApps, setRestrictedApps] = useState([]);
            const [newApp, setNewApp] = useState('');
            const [rules, setRules] = useState([]);

            // Detail View & Selection State
            const [selectedScreenshot, setSelectedScreenshot] = useState(null);

  // 2. Filter & Derived Logic (Optimized with useMemo)
  const uniqueEmployees = useMemo(() => ['All', ...new Set(localScreenshots.map(s => s.employee))], [localScreenshots]);

  const filteredVideoRecordings = useMemo(() => {
    return videoRecordings.filter(v => {
      if (videoSearchQuery) {
        const query = videoSearchQuery.toLowerCase();
            const empName = (v.employee?.fullName || '').toLowerCase();
            if (!empName.includes(query)) return false;
      }
            return true;
    });
  }, [videoRecordings, videoSearchQuery]);

  const filteredScreenshots = useMemo(() => {
              let result = localScreenshots.filter(s => {
      // Generic Filter Logic based on selectedFilters state
      if (selectedFilters.employees.length > 0 && !selectedFilters.employees.includes(s.employeeId)) return false;
      if (selectedFilters.teams.length > 0 && !selectedFilters.teams.some(tid => s.team?.toLowerCase().includes(contextTeams.find(t => t.id === tid)?.name.toLowerCase() || ''))) return false;
      if (selectedFilters.projects.length > 0 && !selectedFilters.projects.some(pid => s.project?.toLowerCase().includes(contextProjects.find(p => p.id === pid)?.name.toLowerCase() || ''))) return false;
      if (selectedFilters.apps.length > 0 && !selectedFilters.apps.some(aid => s.app?.toLowerCase().includes(appsList.find(a => a.id === aid)?.name.toLowerCase() || ''))) return false;
      if (selectedFilters.tasks.length > 0 && !selectedFilters.tasks.some(tid => s.task?.toLowerCase().includes(tasksList.find(t => t.id === tid)?.name.toLowerCase() || ''))) return false;
      if (selectedFilters.screenshotTypes.length > 0 && !selectedFilters.screenshotTypes.includes(s.type)) return false;
      if (selectedFilters.productivityTypes.length > 0 && !selectedFilters.productivityTypes.includes(s.productivity)) return false;
      if (selectedFilters.category.length > 0 && !selectedFilters.category.includes(s.category)) return false;

            // Note: Date filtering is now handled by the backend via timelineDate

            // Text search (Search bar)
            if (searchQuery) {
        const q = searchQuery.toLowerCase();
            const matches =
            s.employee?.toLowerCase().includes(q) ||
            s.app?.toLowerCase().includes(q) ||
            s.project?.toLowerCase().includes(q) ||
            s.task?.toLowerCase().includes(q);
            if (!matches) return false;
      }

            // Dropdown Filter Category
            if (selectedFilterCategory && selectedFilterValue) {
        const val = selectedFilterValue.toLowerCase();
            if (selectedFilterCategory === 'Employees' && !s.employee?.toLowerCase().includes(val)) return false;
            if (selectedFilterCategory === 'Teams' && !s.team?.toLowerCase().includes(val)) return false;
            if (selectedFilterCategory === 'Apps & Websites' && !s.app?.toLowerCase().includes(val)) return false;
            if (selectedFilterCategory === 'Projects' && !s.project?.toLowerCase().includes(val)) return false;
            if (selectedFilterCategory === 'Tasks' && !s.task?.toLowerCase().includes(val)) return false;
            if (selectedFilterCategory === 'Category' && !s.category?.toLowerCase().includes(val)) return false;
            if (selectedFilterCategory === 'Screenshot types' && !s.type?.toLowerCase().includes(val)) return false;
            if (selectedFilterCategory === 'Productivity types' && !s.productivity?.toLowerCase().includes(val)) return false;
      }

            // Quick Filters
            if (selectedEmployee !== 'All' && s.employee !== selectedEmployee) return false;
            if (activeFilter === 'Flagged' && !s.isBlurred) return false;
            if (activeFilter === 'Idle' && s.productivity !== 'idle') return false;
            if (excludeSensitive && s.employeeRole === 'ADMIN') return false;

            return true;
    });

    // Sorting
    return result.sort((a, b) => {
      const timeA = new Date(a.timestamp || a.date).getTime();
            const timeB = new Date(b.timestamp || b.date).getTime();
            return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
  }, [localScreenshots, selectedEmployee, activeFilter, excludeSensitive, selectedPreset, sortOrder, searchQuery, selectedFilterCategory, selectedFilterValue, selectedFilters]);

            // Playback Logic
            const [playbackScreenshots, setPlaybackScreenshots] = useState([]);
            const [isLoadingPlayback, setIsLoadingPlayback] = useState(false);

  useEffect(() => {
              let refreshInterval;
            if (isPlaying && selectedFilters.employees.length === 1) {
        const fetchPlayback = async () => {
              setIsLoadingPlayback(true);
            try {
                const dateStr = timelineDate.toISOString().split('T')[0];
            const res = await screenshotService.getPlaybackScreenshots(selectedFilters.employees[0], dateStr);
            if (res.success) {
              setPlaybackScreenshots(res.data.map(s => ({
                ...s,
                id: s.id,
                employee: s.employee?.fullName || s.employee || 'Unknown',
                image: s.imageUrl?.startsWith('/') ? `${API_BASE_URL.replace(/\/api\/?$/, '')}${s.imageUrl}` : s.imageUrl,
                time: new Date(s.capturedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                timestamp: s.capturedAt,
                productivity: (s.productivity || 'NEUTRAL').toLowerCase(),
                isBlurred: s.blurred || false
              })));
                }
            } catch (err) {
              console.error('Failed to fetch playback screenshots:', err);
            } finally {
              setIsLoadingPlayback(false);
            }
        };

            fetchPlayback();
            // Refresh every 30 seconds for live feel
            refreshInterval = setInterval(fetchPlayback, 30000);
    } else if (!isPlaying) {
              setPlaybackScreenshots([]);
            if (refreshInterval) clearInterval(refreshInterval);
    }
    return () => {
        if (refreshInterval) clearInterval(refreshInterval);
    };
  }, [isPlaying, selectedFilters.employees, timelineDate]);

  const activePlaybackList = useMemo(() => {
    const list = playbackScreenshots.length > 0 ? playbackScreenshots : filteredScreenshots;
    // Always sort ASC for a natural forward video experience
    return [...list].sort((a, b) =>
            new Date(a.capturedAt || a.timestamp || a.date).getTime() - new Date(b.capturedAt || b.timestamp || b.date).getTime()
            );
  }, [playbackScreenshots, filteredScreenshots]);

  const progress = useMemo(() =>
    activePlaybackList.length > 0 ? ((playbackIndex + 1) / activePlaybackList.length) * 100 : 0
            , [playbackIndex, activePlaybackList]);

  const currentPlaybackTime = useMemo(() =>
            activePlaybackList[playbackIndex]?.time || "09:00 AM"
            , [playbackIndex, activePlaybackList]);

  useEffect(() => {
              let interval;
    if (isPlaying && activePlaybackList.length > 0) {
      // Auto-open modal on first play if not already open
      const currentItem = activePlaybackList[playbackIndex];
            if (currentItem) {
              setSelectedScreenshot({
                ...currentItem,
                effectiveBlur: globalBlur || currentItem.isBlurred
              });
      }

      interval = setInterval(() => {
              setPlaybackIndex((prev) => {
                const next = prev + 1;
                if (next >= activePlaybackList.length) {
                  // Stay at the end, but KEEP isPlaying = true so it waits for new screenshots
                  return prev;
                }
                // Update modal content for next item
                const nextItem = activePlaybackList[next];
                if (nextItem) {
                  setSelectedScreenshot({
                    ...nextItem,
                    effectiveBlur: globalBlur || nextItem.isBlurred
                  });
                }
                return next;
              });
      }, 2000);
    }
    return () => clearInterval(interval);
  }, [isPlaying, activePlaybackList, globalBlur]);

  // 3. Optimized Handlers (useCallback)
  const handleCloseModal = useCallback(() => {
              setSelectedScreenshot(null);
            setIsPlaying(false);
  }, []);

  const handleNext = useCallback(() => {
    if (filteredScreenshots.length === 0) return;
            const nextIndex = (playbackIndex + 1) % filteredScreenshots.length;
            setPlaybackIndex(nextIndex);
            const nextItem = filteredScreenshots[nextIndex];
            setSelectedScreenshot({
              ...nextItem,
              effectiveBlur: globalBlur || nextItem.isBlurred
    });
  }, [filteredScreenshots, playbackIndex, globalBlur]);

  const handlePrev = useCallback(() => {
    if (filteredScreenshots.length === 0) return;
            const prevIndex = (playbackIndex - 1 + filteredScreenshots.length) % filteredScreenshots.length;
            setPlaybackIndex(prevIndex);
            const prevItem = filteredScreenshots[prevIndex];
            setSelectedScreenshot({
              ...prevItem,
              effectiveBlur: globalBlur || prevItem.isBlurred
    });
  }, [filteredScreenshots, playbackIndex, globalBlur]);

  const handleLoadArchive = useCallback(async () => {
    if (isLoadingArchive) return;
    setIsLoadingArchive(true);
    try {
      const nextPage = page + 1;
      await fetchScreenshots(nextPage);
      setPage(nextPage);
    } catch (err) {
      console.error('Failed to load archive screenshots:', err);
    } finally {
      setIsLoadingArchive(false);
    }
  }, [isLoadingArchive, page, fetchScreenshots]);

  const handleDelete = useCallback((id) => {
              setScreenshotToDelete(id);
            setIsDeleteModalOpen(true);
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!screenshotToDelete) return;
            try {
              await deleteScreenshot(screenshotToDelete);
        setBackendScreenshots(prev => prev.filter(s => s.id !== screenshotToDelete));
            setIsDeleteModalOpen(false);
            setScreenshotToDelete(null);
            if (addNotification) addNotification('Success', 'Screenshot deleted successfully', 'success');
    } catch (err) {
              console.error('Failed to delete screenshot:', err);
            if (addNotification) addNotification('Error', 'Failed to delete screenshot', 'error');
    }
  }, [deleteScreenshot, screenshotToDelete, addNotification]);

  const handleBlurToggleBackend = useCallback(async (id) => {
    try {
              await screenshotService.toggleBlur(id);
      // Update local state to reflect change
      setBackendScreenshots(prev => prev.map(s => s.id === id ? {...s, blurred: !s.blurred } : s));
    } catch (err) {
              console.error('Failed to toggle blur:', err);
    }
  }, []);

  const handleDownload = useCallback(async (url) => {
    if (!url) return;
            try {
      const baseUrl = API_BASE_URL.replace('/api', '');
            const fullUrl = url.startsWith('http') ? url : `${baseUrl}${url}`;

            const response = await fetch(fullUrl);
            if (!response.ok) throw new Error('Network response was not ok');

            const blob = await response.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = url.split('?')[0].split('/').pop() || 'screenshot.png';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(blobUrl);

            if (addNotification) addNotification('Downloading...', 'Your screenshot download has started.', 'info');
    } catch (err) {
              console.error('Download failed:', err);
            if (addNotification) addNotification('Error', 'Failed to download screenshot. Check your connection.', 'error');
    }
  }, [addNotification]);

  const handleViewScreenshot = useCallback((screenshot) => {
    const idx = activePlaybackList.findIndex(s => s.id === screenshot.id);
            if (idx !== -1) {
              setPlaybackIndex(idx);
    }
            setSelectedScreenshot({
              ...screenshot,
              effectiveBlur: globalBlur || screenshot.isBlurred
    });
            // Start auto-play from this moment as requested
            setIsPlaying(true);
  }, [activePlaybackList, globalBlur]);

  const handleDateSelect = useCallback((date) => {
    if (date > new Date()) return;
            setTimelineDate(new Date(date));
            setShowCalendar(false);
            setPlaybackIndex(0);
            setIsPlaying(false);
  }, []);

  const handleCaptureRealScreen = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({video: true });
            const video = document.createElement('video');
            video.srcObject = stream;
            video.play();
      
      await new Promise(resolve => {video.onplaying = resolve; });

            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      stream.getTracks().forEach(track => track.stop());

      canvas.toBlob(async (blob) => {
        if (!blob) return;
            const formData = new FormData();
            formData.append('image', blob, 'real-screenshot.png');
         
         const validEmployeeId = 
           (selectedFilters.employees.length > 0 && selectedFilters.employees[0]) ||
           user?.employeeId ||
           (employeesList.length > 0 ? employeesList[0].id : null) ||
           (contextEmployees.length > 0 ? contextEmployees[0].id : null);

         if (!validEmployeeId) {
           toast.error('No employee found to attach this screenshot to!');
           return;
         }

         formData.append('employeeId', validEmployeeId);
         formData.append('productivity', 'PRODUCTIVE');
         formData.append('blurred', 'false');

         const res = await screenshotService.uploadRealScreenshot(formData);
         if (res && res.success) {
           toast.success('Real screen captured and saved to database!');
           if (addNotification) addNotification('Success', 'Real screenshot saved!', 'success');
           fetchScreenshots(0);
         } else {
           toast.error(res?.message || 'Error saving screenshot.');
         }
      }, 'image/png');
    } catch (err) {
              console.error('Failed to capture screen:', err);
    }
  };





  const handleLoadMore = () => {
    const nextPage = page + 1;
            setPage(nextPage);
            fetchScreenshots(nextPage);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!selectedScreenshot) return;
            if (e.key === 'ArrowRight') handleNext();
            if (e.key === 'ArrowLeft') handlePrev();
            if (e.key === 'Escape') handleCloseModal();
    };
            window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedScreenshot, handleNext, handlePrev, handleCloseModal]);


  // Helper for filter display labels
  const getFilterLabel = (id) => {
    switch (id) {
      case 'employees': return 'Employees';
            case 'teams': return 'Teams';
            case 'projects': return 'Projects';
            case 'apps': return 'Apps & Websites';
            case 'tasks': return 'Tasks';
            case 'screenshotTypes': return 'Screenshot types';
            case 'productivityTypes': return 'Productivity types';
            case 'category': return 'Category';
            default: return id;
    }
  };

  const getFilterList = (id) => {
    switch (id) {
      case 'employees': return employeesList;
            case 'teams': return teamsList;
            case 'projects': return projectsList;
            case 'apps': return appsList;
            case 'tasks': return tasksList;
            case 'screenshotTypes': return screenshotTypesList;
            case 'productivityTypes': return productivityTypesList;
            case 'category': return categoryList;
            default: return [];
    }
  };

  const handleFilterSelection = (type, selectedIds) => {
    setSelectedFilters(prev => ({
      ...prev,
      [type]: selectedIds
    }));
    if (type === 'employees') {
      const nextParams = new URLSearchParams(searchParams);
      if (selectedIds.length === 1) {
        nextParams.set('employee', selectedIds[0]);
      } else {
        nextParams.delete('employee');
      }
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleClearFilter = (type) => {
    setSelectedFilters(prev => ({
      ...prev,
      [type]: []
    }));
    if (type === 'employees' && searchParams.has('employee')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('employee');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const getEmptyMessage = (type) => {
    switch (type) {
      case 'employees': return 'No available employee';
            case 'teams': return 'No available team';
            case 'projects': return 'No available project';
            case 'apps': return 'No available app';
            case 'tasks': return 'No available task';
            case 'screenshotTypes': return 'No available type';
            case 'productivityTypes': return 'No available productivity type';
            case 'category': return 'No available category';
            default: return 'No available item';
    }
  };

            return (
    <>
              <div className="space-y-3 pb-10 px-2 sm:px-4 max-w-full overflow-x-hidden box-border animate-fade-in">
                {/* Header */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                    <h1 className="font-serif text-2xl sm:text-3xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Visual Monitoring</h1>

                    {/* Main Navigation Tabs */}
                    <div className="flex items-center gap-1 bg-[#EEE8DD] dark:bg-[#252B20] p-1 rounded-xl border border-[#D6CDBC] dark:border-[#384232]">
                      <button
                        onClick={() => setActiveMainTab('screenshots')}
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-all cursor-pointer",
                          activeMainTab === 'screenshots'
                            ? "bg-[#30382B] text-[#FDFBF7] shadow-warm-xs"
                            : "text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]"
                        )}
                      >
                        <Camera size={13} className={activeMainTab === 'screenshots' ? "text-[#D3B98D]" : ""} />
                        <span>Screenshots</span>
                        <span className={cn(
                          "text-[10px] px-1.5 py-0.2 rounded-full font-bold",
                          activeMainTab === 'screenshots' ? "bg-[#3C4536] text-[#D3B98D]" : "bg-[#D6CDBC]/50 text-[#777367]"
                        )}>
                          {filteredScreenshots.length}
                        </span>
                      </button>

                      <button
                        onClick={() => setActiveMainTab('live')}
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-all cursor-pointer",
                          activeMainTab === 'live'
                            ? "bg-[#30382B] text-[#FDFBF7] shadow-warm-xs"
                            : "text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]"
                        )}
                      >
                        <Monitor size={13} className={activeMainTab === 'live' ? "text-[#D3B98D]" : ""} />
                        <span>Live Screen</span>
                        <span className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          activeMainTab === 'live' ? "bg-emerald-400 animate-pulse" : "bg-emerald-500/70"
                        )} />
                      </button>
                    </div>
                  </div>

                  {/* Top Controls (Screenshots tab only) */}
                  {activeMainTab === 'screenshots' && (
                    <div className="flex items-center gap-2.5 flex-nowrap shrink-0">
                      {role === 'EMPLOYEE' && (
                        <button
                          onClick={handleCaptureRealScreen}
                          className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-500/20 active:scale-95 transition-all flex items-center gap-2"
                          title="Capture and upload your actual screen as a demo"
                        >
                          <Camera size={16} />
                          <span>Capture Real Screen</span>
                        </button>
                      )}

                      {/* Active Filter Tags */}
                      {Object.entries(selectedFilters).map(([key, value]) => {
                        if (value.length === 0) return null;
                        return (
                          <div key={key} className="flex items-center gap-2 bg-[#B9955B]/15 dark:bg-[#B9955B]/15 border border-[#B9955B]/30 rounded-xl px-3 py-2 shadow-sm animate-in fade-in zoom-in duration-200">
                            <span className="text-xs font-bold text-[#B9955B] dark:text-[#D3B98D]">{getFilterLabel(key)} <span className="text-[#8E784D] dark:text-[#C5A876]">({value.length})</span></span>
                            <button 
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleClearFilter(key);
                              }} 
                              className="p-1 hover:bg-[#B9955B]/25 rounded-md text-[#B9955B] dark:text-[#D3B98D] hover:text-[#30382B] dark:hover:text-[#F5F1E9] transition-colors cursor-pointer"
                              title="Clear filter"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        );
                      })}

                      {/* Parameters Dropdown */}
                      {role !== 'EMPLOYEE' && (
                        <div className="relative" ref={filterRef}>
                          <button
                            onClick={() => setShowAddFilterDropdown(!showAddFilterDropdown)}
                            className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] bg-[#FBF9F5] dark:bg-slate-900 border border-[#D6CDBC] dark:border-slate-800 hover:border-[#B9955B] transition-all shadow-warm-xs cursor-pointer"
                          >
                            <SlidersHorizontal size={12} className="text-[#B9955B]" />
                            <span>Parameters</span>
                          </button>

                          {showAddFilterDropdown && (
                            <div className="absolute top-full left-0 mt-2 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden py-1 animate-in fade-in zoom-in duration-200 origin-top-left">
                              <div className="px-3 py-2 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800 mb-1">Query Parameters</div>
                              {[
                                { id: 'employees', label: 'Employees' },
                                { id: 'teams', label: 'Teams' },
                                { id: 'projects', label: 'Projects' },
                                { id: 'apps', label: 'Apps & Websites' },
                                { id: 'tasks', label: 'Tasks' },
                                { id: 'category', label: 'Category' },
                                { id: 'screenshotTypes', label: 'Screenshot types' },
                                { id: 'productivityTypes', label: 'Productivity types' }
                              ].map(f => (
                                <button
                                  key={f.id}
                                  onClick={() => {
                                    setActiveFilterModal(f.id);
                                    setShowAddFilterDropdown(false);
                                  }}
                                  className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-bold transition-colors"
                                >
                                  {f.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div data-date-sort-group="true" className="flex items-center gap-2 flex-nowrap shrink-0">
{/* Calendar Date Picker */}
                      <div className="relative" ref={calendarRef}>
                        <button
                          onClick={() => setShowCalendarDropdown(!showCalendarDropdown)}
                          className="flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm cursor-pointer"
                        >
                          <Calendar size={14} className="text-primary-500" />
                          <span>
                            {isAllHistory ? 'All History' : isToday ? 'Today' : timelineDate.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                          <ChevronDown size={14} className={cn("transition-transform duration-200", showCalendarDropdown && "rotate-180")} />
                        </button>

                        {showCalendarDropdown && (
                          <div className="absolute top-full right-0 mt-2 w-[320px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-[100] overflow-hidden animate-in fade-in zoom-in duration-200 origin-top-right p-4">
                            <div className="space-y-4">
                              <div>
                                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3 block">Quick Select</label>
                                <div className="grid grid-cols-3 gap-2">
                                  <button
                                    onClick={() => { setTimelineDate(new Date()); setIsAllHistory(false); setShowCalendarDropdown(false); }}
                                    className={cn(
                                      "px-2.5 py-2 rounded-lg text-xs font-bold transition-all border",
                                      isToday && !isAllHistory ? "bg-primary-600 text-white border-primary-600" : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-200"
                                    )}
                                  >
                                    Today
                                  </button>
                                  <button
                                    onClick={() => {
                                      const yesterday = new Date();
                                      yesterday.setDate(yesterday.getDate() - 1);
                                      setTimelineDate(yesterday);
                                      setIsAllHistory(false);
                                      setShowCalendarDropdown(false);
                                    }}
                                    className="px-2.5 py-2 rounded-lg text-xs font-bold bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-transparent hover:border-slate-200 transition-all"
                                  >
                                    Yesterday
                                  </button>
                                  <button
                                    onClick={() => {
                                      setIsAllHistory(true);
                                      setShowCalendarDropdown(false);
                                    }}
                                    className={cn(
                                      "px-2.5 py-2 rounded-lg text-xs font-bold transition-all border",
                                      isAllHistory ? "bg-primary-600 text-white border-primary-600" : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-200"
                                    )}
                                  >
                                    All History
                                  </button>
                                </div>
                              </div>

                              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                                <div className="flex items-center justify-between mb-4">
                                  <button onClick={() => {
                                    const newDate = new Date(viewDate);
                                    newDate.setMonth(newDate.getMonth() - 1);
                                    setViewDate(newDate);
                                  }} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors">
                                    <ChevronLeft size={16} />
                                  </button>
                                  <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                    {viewDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                                  </span>
                                  <button onClick={() => {
                                    const newDate = new Date(viewDate);
                                    newDate.setMonth(newDate.getMonth() + 1);
                                    setViewDate(newDate);
                                  }} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors">
                                    <ChevronRight size={16} />
                                  </button>
                                </div>

                                <div className="grid grid-cols-7 gap-1 text-center mb-2">
                                  {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
                                    <span key={d} className="text-[10px] font-black text-slate-400 uppercase">{d}</span>
                                  ))}
                                </div>

                                <div className="grid grid-cols-7 gap-1">
                                  {Array.from({ length: new Date(viewDate.getFullYear(), viewDate.getMonth(), 1).getDay() }).map((_, i) => (
                                    <div key={`empty-${i}`} />
                                  ))}
                                  {Array.from({ length: new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0).getDate() }).map((_, i) => {
                                    const day = i + 1;
                                    const currentDay = new Date(viewDate.getFullYear(), viewDate.getMonth(), day);
                                    const isSelected = timelineDate.toDateString() === currentDay.toDateString();
                                    const isTodayCircle = new Date().toDateString() === currentDay.toDateString();
                                    const isFuture = currentDay > new Date();

                                    return (
                                      <button
                                        key={day}
                                        disabled={isFuture}
                                        onClick={() => {
                                          setTimelineDate(currentDay);
                                          setIsAllHistory(false);
                                          setShowCalendarDropdown(false);
                                        }}
                                        className={cn(
                                          "h-8 w-8 rounded-lg text-xs font-bold flex items-center justify-center transition-all",
                                          isSelected ? "bg-primary-600 text-white shadow-lg shadow-primary-600/20 scale-110 z-10" :
                                            isFuture ? "text-slate-200 dark:text-slate-800 cursor-not-allowed" :
                                              isTodayCircle ? "text-primary-600 border border-primary-200 dark:border-primary-500/20" :
                                                "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                        )}
                                      >
                                        {day}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Sort Dropdown */}
                      <div className="relative">
                        <select
                          value={sortOrder}
                          onChange={(e) => setSortOrder(e.target.value)}
                          className="appearance-none h-8 pl-2.5 pr-7 bg-[#FBF9F5] dark:bg-slate-900 border border-[#D6CDBC] dark:border-slate-800 rounded-xl text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer transition-all focus:outline-none"
                        >
                          <option value="newest">Newest</option>
                          <option value="oldest">Oldest</option>
                        </select>
                        <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#777367] pointer-events-none" />
                      </div>
</div>
                    </div>
                  )}

                  {/* Top Controls (Videos Tab) */}
                  {activeMainTab === 'videos' && (
                    <div className="flex items-center gap-2.5 flex-nowrap shrink-0">
                      {role === 'EMPLOYEE' && (
                        <>
                          {!isRecordingVideo ? (
                            <button
                              onClick={handleStartScreenRecording}
                              disabled={isUploadingVideo}
                              className="px-4 py-2 bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-rose-500/20 active:scale-95 transition-all flex items-center gap-2 animate-in fade-in cursor-pointer whitespace-nowrap shrink-0"
                              title="Start screen recording to capture and save video session"
                            >
                              {isUploadingVideo ? (
                                <>
                                  <Loader2 size={16} className="animate-spin" />
                                  <span>Saving Video...</span>
                                </>
                              ) : (
                                <>
                                  <Video size={16} />
                                  <span>Record Screen Video</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <button
                              onClick={handleStopScreenRecording}
                              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-bold shadow-lg shadow-rose-600/30 active:scale-95 transition-all flex items-center gap-2 animate-pulse whitespace-nowrap shrink-0"
                              title="Stop recording and save video"
                            >
                              <span className="h-2 w-2 rounded-full bg-white animate-ping" />
                              <Square size={14} className="fill-current" />
                              <span>Stop Recording ({formatRecordingTimer(recordingSeconds)})</span>
                            </button>
                          )}
                        </>
                      )}

                      <button
                        onClick={fetchVideos}
                        disabled={loadingVideos}
                        className="p-2.5 bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] text-[#777367] dark:text-[#F5F1E9] rounded-xl transition-all shadow-warm-xs cursor-pointer shrink-0"
                        title="Refresh video list"
                      >
                        <RefreshCw size={16} className={cn(loadingVideos && "animate-spin text-[#B9955B]")} />
                      </button>
                    </div>
                  )}
                </div>

                {/* ── Screenshots Tab View ────────────────────────────────────────── */}
                {activeMainTab === 'screenshots' && (
                  <>
                    {/* Selection & Bulk Actions Bar */}
                    {role !== 'EMPLOYEE' && (
                      <div className="flex flex-wrap items-center gap-2.5 bg-[#FBF9F5] dark:bg-slate-900 px-3.5 py-2 rounded-xl border border-[#D6CDBC] dark:border-slate-800 shadow-warm-xs">
                        {role === 'ADMIN' && (
                          <>
                            <button
                              onClick={toggleSelectionMode}
                              className={cn(
                                "h-8 px-2.5 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1.5 border cursor-pointer",
                                isSelectionMode
                                  ? "bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/20 shadow-inner"
                                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs"
                              )}
                            >
                              <CheckSquare size={13} />
                              <span>{isSelectionMode ? 'Cancel Selection' : 'Select Mode'}</span>
                            </button>

                            {isSelectionMode && (
                              <div className="flex items-center gap-2 w-full sm:w-auto">
                                <button
                                  onClick={handleSelectAllScreenshots}
                                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer"
                                >
                                  Select All
                                </button>
                                <div className="h-4 w-[1px] bg-slate-200 dark:bg-slate-800" />
                                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                  {selectedIds.length} Selected
                                </span>
                                <button
                                  onClick={() => {
                                    if (selectedIds.length > 0) setIsBulkDeleteModalOpen(true);
                                  }}
                                  disabled={selectedIds.length === 0 || isBulkDeleting}
                                  className="ml-auto px-3 py-1.5 bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
                                >
                                  {isBulkDeleting ? <RefreshCw size={13} className="animate-spin" /> : <Trash2 size={13} />}
                                  <span>Delete Selected</span>
                                </button>
                              </div>
                            )}
                          </>
                        )}

                        {role !== 'EMPLOYEE' && (
                          <div className="ml-auto flex items-center gap-2 bg-[#EEE8DD]/60 dark:bg-slate-800/50 px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-slate-700">
                            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide">Global Blur</span>
                            <button
                              onClick={() => { setGlobalBlur(!globalBlur); updateSetting('globalBlur', !globalBlur); }}
                              className={cn(
                                "relative h-4 w-8 flex-shrink-0 rounded-full transition-colors duration-300 focus:outline-none cursor-pointer",
                                globalBlur ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                              )}
                            >
                              <span
                                className={cn(
                                  "block h-3 w-3 transform rounded-full bg-white shadow-sm transition-transform duration-300",
                                  globalBlur ? "translate-x-4" : "translate-x-0.5"
                                )}
                              />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Empty State or Content */}
                    {loadingScreenshots ? (
                      <div className="flex flex-col items-center justify-center py-32 px-4 space-y-4">
                        <div className="relative">
                          <div className="h-16 w-16 border-4 border-primary-500/10 border-t-primary-500 rounded-full animate-spin" />
                          <Calendar size={24} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-primary-500 animate-pulse" />
                        </div>
                        <div className="text-center">
                          <h3 className="text-lg font-black text-slate-800 dark:text-white mb-1">Loading {isToday ? 'Today' : 'Archive'}</h3>
                          <p className="text-sm font-bold text-slate-500 dark:text-slate-400">Fetching screenshots for {timelineDate.toLocaleDateString([], { month: 'long', day: 'numeric' })}</p>
                        </div>
                      </div>
                    ) : filteredScreenshots.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-24 px-4">
                        <div className="w-48 h-48 mb-6">
                          <svg viewBox="0 0 200 200" className="w-full h-full">
                            <circle cx="100" cy="100" r="80" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" />
                            <circle cx="85" cy="90" r="5" fill="#94A3B8" />
                            <circle cx="115" cy="90" r="5" fill="#94A3B8" />
                            <path d="M 85 115 Q 100 125 115 115" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
                            <path d="M 130 130 L 160 160" stroke="#CBD5E1" strokeWidth="8" strokeLinecap="round" />
                            <circle cx="165" cy="165" r="20" fill="none" stroke="#CBD5E1" strokeWidth="8" />
                          </svg>
                        </div>
                        <h3 className="text-xl font-black text-slate-800 dark:text-white mb-2 text-center">No screenshots found for the selected period</h3>
                        <p className="text-slate-500 dark:text-slate-400 font-medium text-center max-w-md">
                          Try to change the period or go to the settings and check if screenshots are enabled.
                        </p>
                      </div>
                    ) : (
                      <>




                        {/* 4. Screenshot Grid Grouped by Date (Insightful Image 3) */}
                        <div className="space-y-8">
                                {Object.entries(
                                  filteredScreenshots.reduce((acc, s) => {
                                    const d = new Date(s.timestamp || s.capturedAt);
                                    const dayKey = isNaN(d.getTime()) ? 'Recent Captures' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: '2-digit' });
                                    if (!acc[dayKey]) acc[dayKey] = [];
                                    acc[dayKey].push(s);
                                    return acc;
                                  }, {})
                                ).map(([dayLabel, shots]) => (
                                  <div key={dayLabel} className="space-y-4">
                                    {/* Insightful Day Header */}
                                    <div className="flex items-center gap-2.5 pb-1 border-b border-slate-100 dark:border-slate-800/80">
                                      <span className="w-2.5 h-2.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                                      <h3 className="text-sm font-black text-slate-700 dark:text-slate-300">
                                        {dayLabel}
                                      </h3>
                                      <span className="text-[11px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                                        {shots.length} {shots.length === 1 ? 'screenshot' : 'screenshots'}
                                      </span>
                                    </div>

                                    {/* Grid for this day */}
                                    <div className={cn(
                                      "grid gap-6 transition-all duration-500",
                                      viewMode === 'grid' ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" : "grid-cols-1 max-w-4xl mx-auto"
                                    )}>
                                      {shots.map((s, index) => (
                                        <div key={s.id || s.id_val} className={cn("transition-all duration-500", isPlaying && index === playbackIndex && viewMode === 'grid' ? "scale-105 ring-4 ring-amber-500/20 rounded-2xl z-10" : "")}>
                                          <ScreenshotCard
                                            {...s}
                                            viewMode={viewMode}
                                            globalBlur={globalBlur}
                                            onDelete={role === 'ADMIN' ? handleDelete : null}
                                            onDownload={handleDownload}
                                            onBlurToggle={handleBlurToggleBackend}
                                            onView={(data) => handleViewScreenshot(data, index)}
                                            onViewLive={handleStartPlayback}
                                            isSelectionMode={isSelectionMode}
                                            isSelected={selectedIds.includes(s.id)}
                                            onToggleSelection={onToggleSelection}
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {hasMore && filteredScreenshots.length > 0 && (
                                <div className="flex justify-center mt-6">
                                  <button
                                    type="button"
                                    onClick={handleLoadMore}
                                    disabled={loadingMore}
                                    className="px-8 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-all text-sm flex items-center gap-2 active:scale-95 disabled:opacity-50"
                                  >
                                    {loadingMore ? <RefreshCw size={16} className="animate-spin" /> : <ChevronDown size={16} />}
                                    <span>{loadingMore ? 'Loading...' : 'Load More'}</span>
                                  </button>
                                </div>
                              )}


                            </>
                          )}
                        </>
      )}

                        {/* ── Live Screen Tab View (View-Only, Never Saved) ───────────────── */}
                        {activeMainTab === 'live' && (
                          <LiveScreenTab
                            employees={contextEmployees}
                            initialEmployeeId={selectedFilters.employees[0] || employeeParam || ''}
                            socket={socket}
                          />
                        )}

                      </div>

                    {/* ── Live Stream Viewer Modal ─────────────────────────────────────────── */}
                    <LiveStreamModal
                      isOpen={!!viewingLiveEmployee}
                      onClose={() => setViewingLiveEmployee(null)}
                      employee={viewingLiveEmployee}
                      socket={socket}
                    />

                    {/* ── Video Playback Modal (Phase 2) ─────────────────────────────────── */}
                    <VideoPlaybackModal
                      isOpen={isVideoModalOpen}
                      onClose={() => {
                        setIsVideoModalOpen(false);
                        setActivePlaybackVideo(null);
                      }}
                      playlist={activeVideoPlaylist}
                      initialIndex={activeVideoIndex}
                      onDeleteVideo={(videoId) => {
                        setVideoToDelete(videoId);
                        setIsVideoDeleteModalOpen(true);
                      }}
                      canDelete={role === 'ADMIN'}
                    />

                    {/* Generic Selection Modal (Handles all filter types) */}
                    {activeFilterModal && (
                      <GenericSelectionModal
                        isOpen={!!activeFilterModal}
                        onClose={() => setActiveFilterModal(null)}
                        title={getFilterLabel(activeFilterModal).toUpperCase()}
                        items={getFilterList(activeFilterModal)}
                        selectedIds={selectedFilters[activeFilterModal]}
                        onSelectionChange={(ids) => handleFilterSelection(activeFilterModal, ids)}
                        placeholder="Search"
                        emptyMessage={getEmptyMessage(activeFilterModal)}
                      />
                    )}

                    {/* Restricted Apps Modal */}
                    {showRestrictedApps && (
                      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm animate-fade-in">
                        <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-scale-in border border-slate-200 dark:border-slate-800">
                          <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-[#fcfdfe] dark:bg-slate-800/50">
                            <div>
                              <h3 className="text-lg font-black text-slate-900 dark:text-white">Restricted Apps</h3>
                              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Auto-pause tracking</p>
                            </div>
                            <button onClick={() => setShowRestrictedApps(false)} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all">
                              <X size={20} className="text-slate-500 dark:text-slate-400" />
                            </button>
                          </div>
                          <div className="p-6 space-y-4">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                placeholder="Add app (e.g. Netflix)"
                                value={newApp}
                                onChange={(e) => setNewApp(e.target.value)}
                                className="flex-1 px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary-500/10 min-h-[44px] text-slate-700 dark:text-slate-300 placeholder:text-slate-400"
                              />
                              <button
                                onClick={() => {
                                  if (newApp) {
                                    setRestrictedApps([...restrictedApps, newApp]);
                                    setNewApp('');
                                  }
                                }}
                                className="px-6 py-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-sm font-bold hover:bg-slate-800 dark:hover:bg-slate-100 transition-all min-h-[44px]"
                              >
                                Add
                              </button>
                            </div>
                            <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-2">
                              {restrictedApps.map(app => (
                                <div key={app} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700 group">
                                  <span className="text-sm font-bold text-slate-700 dark:text-slate-300">{app}</span>
                                  <button
                                    onClick={() => setRestrictedApps(restrictedApps.filter(a => a !== app))}
                                    className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="p-6 bg-[#fcfdfe] dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800">
                            <button onClick={() => setShowRestrictedApps(false)} className="w-full py-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-sm font-bold shadow-lg shadow-slate-900/20 dark:shadow-white/20 active:scale-95 transition-all">Save Changes</button>
                          </div>
                        </div>
                      </div>
                    )}

                    {showCaptureRules && (
                      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm animate-fade-in">
                        <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-scale-in border border-slate-200 dark:border-slate-800">
                          <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-[#fcfdfe] dark:bg-slate-800/50">
                            <div>
                              <h3 className="text-lg font-black text-slate-900 dark:text-white">Capture Rules</h3>
                              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Global engine behavior</p>
                            </div>
                            <button onClick={() => setShowCaptureRules(false)} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all">
                              <X size={20} className="text-slate-500 dark:text-slate-400" />
                            </button>
                          </div>
                          <div className="p-6 space-y-3">
                            {rules.map(rule => (
                              <button
                                key={rule.id}
                                onClick={() => setRules(rules.map(r => r.id === rule.id ? { ...r, enabled: !r.enabled } : r))}
                                className={cn(
                                  "w-full flex items-center justify-between p-4 rounded-2xl border transition-all text-left",
                                  rule.enabled ? "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20" : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 grayscale opacity-60"
                                )}
                              >
                                <div>
                                  <h4 className="text-sm font-black text-slate-900 dark:text-white">{rule.name}</h4>
                                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{rule.desc}</p>
                                </div>
                                <div className={cn(
                                  "h-6 w-11 rounded-full relative transition-all duration-300",
                                  rule.enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-600"
                                )}>
                                  <div className={cn(
                                    "absolute top-1 h-4 w-4 bg-white rounded-full transition-all duration-300 shadow-sm",
                                    rule.enabled ? "left-6" : "left-1"
                                  )} />
                                </div>
                              </button>
                            ))}
                          </div>
                          <div className="p-6 bg-[#fcfdfe] dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800">
                            <button onClick={() => setShowCaptureRules(false)} className="w-full py-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-sm font-bold shadow-lg shadow-slate-900/20 dark:shadow-white/20 active:scale-95 transition-all">Apply Policy</button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Detail View Modal */}
                    {selectedScreenshot && (
                      <div
                        className="fixed inset-0 z-[110] flex items-center justify-center p-4 md:p-10 bg-slate-900/95 dark:bg-black/95 backdrop-blur-xl animate-fade-in"
                        onClick={handleCloseModal}
                      >
                        <div
                          className="relative w-full max-w-6xl aspect-video bg-black rounded-3xl shadow-2xl overflow-hidden animate-scale-in border border-white/10"
                          onClick={e => e.stopPropagation()}
                        >
                          {/* Header Actions */}
                          <div className="absolute top-0 inset-x-0 p-4 sm:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 z-50 bg-gradient-to-b from-black/80 to-transparent pointer-events-auto">
                            <div className="flex items-center gap-3 sm:gap-4">
                              <div className="h-10 w-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white backdrop-blur-md flex-shrink-0">
                                {selectedScreenshot.employee.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-white font-black text-base sm:text-lg leading-none mb-1 truncate">{selectedScreenshot.employee}</h3>
                                <p className="text-white/60 text-[10px] sm:text-xs font-bold uppercase tracking-widest">{selectedScreenshot.time}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
                              <button
                                onClick={() => handleDownload(selectedScreenshot.image || selectedScreenshot.url)}
                                className="flex-1 sm:flex-none h-10 sm:h-12 px-4 sm:px-6 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl sm:rounded-2xl flex items-center justify-center gap-2 transition-all backdrop-blur-md font-bold text-xs sm:text-sm"
                              >
                                <Download size={16} className="sm:w-[18px] sm:h-[18px]" />
                                <span>Download</span>
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleCloseModal(); }}
                                className="h-10 w-10 sm:h-12 sm:w-12 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl sm:rounded-2xl flex items-center justify-center transition-all backdrop-blur-md cursor-pointer group flex-shrink-0"
                                title="Close View"
                              >
                                <X size={20} className="sm:w-6 sm:h-6 group-hover:rotate-90 transition-transform duration-300" />
                              </button>
                            </div>
                          </div>

                          {/* Navigation Buttons */}
                          <div className="absolute inset-y-0 left-0 flex items-center p-4 z-40 pointer-events-none">
                            <button
                              onClick={(e) => { e.stopPropagation(); handlePrev(); }}
                              className="h-14 w-14 rounded-full bg-white/5 hover:bg-white/10 text-white flex items-center justify-center border border-white/10 backdrop-blur-md transition-all active:scale-90 pointer-events-auto"
                            >
                              <ChevronLeft size={32} />
                            </button>
                          </div>
                          <div className="absolute inset-y-0 right-0 flex items-center p-4 z-40 pointer-events-none">
                            <button
                              onClick={(e) => { e.stopPropagation(); handleNext(); }}
                              className="h-14 w-14 rounded-full bg-white/5 hover:bg-white/10 text-white flex items-center justify-center border border-white/10 backdrop-blur-md transition-all active:scale-90 pointer-events-auto"
                            >
                              <ChevronRight size={32} />
                            </button>
                          </div>

                          {/* Image */}
                          <img
                            src={getImageUrl(selectedScreenshot.image || selectedScreenshot.url || selectedScreenshot.imageUrl)}
                            alt="Full View"
                            className={cn(
                              "w-full h-full object-contain transition-all duration-1000",
                              selectedScreenshot.effectiveBlur ? "blur-3xl scale-125 opacity-30" : "scale-100"
                            )}
                          />

                          {/* Privacy Warning Overlay */}
                          {selectedScreenshot.effectiveBlur && (
                            <div className="absolute inset-0 flex items-center justify-center z-20">
                              <div className="max-w-md text-center p-8 bg-black/40 backdrop-blur-2xl rounded-[3rem] border border-white/10 shadow-2xl">
                                <div className="h-20 w-20 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-6 border border-emerald-500/30">
                                  <Shield size={40} className="text-emerald-400" />
                                </div>
                                <h4 className="text-2xl font-black text-white mb-2 tracking-tight">Content Restricted</h4>
                                <p className="text-white/60 font-medium text-sm leading-relaxed mb-8">
                                  This screenshot contains sensitive information and has been automatically blurred per company policy.
                                </p>
                                <button
                                  onClick={() => setSelectedScreenshot({ ...selectedScreenshot, effectiveBlur: false })}
                                  className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-slate-900 font-bold rounded-2xl transition-all shadow-lg shadow-emerald-500/20 active:scale-95"
                                >
                                  Override Blur (Audit Only)
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Footer Info */}
                          <div className="absolute bottom-0 inset-x-0 p-4 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-3 z-30 bg-gradient-to-t from-black/90 via-black/40 to-transparent">
                            <div className="flex items-center gap-3">
                              <span className="text-white text-xs sm:text-sm font-bold">
                                {selectedScreenshot.time} • {selectedScreenshot.employee}
                              </span>
                              {selectedScreenshot.productivity && (
                                <span className={cn(
                                  "px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider",
                                  selectedScreenshot.productivity === 'productive' ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                                )}>
                                  {selectedScreenshot.productivity}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-white/60 font-medium">
                              Use <span className="text-white font-bold">←</span> / <span className="text-white font-bold">→</span> arrows or side buttons to browse
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                    <DeleteConfirmationModal
                      isOpen={isDeleteModalOpen}
                      onClose={() => setIsDeleteModalOpen(false)}
                      onConfirm={handleConfirmDelete}
                      isEmployee={role === 'EMPLOYEE'}
                    />
                    <DeleteConfirmationModal
                      isOpen={isVideoDeleteModalOpen}
                      onClose={() => {
                        setIsVideoDeleteModalOpen(false);
                        setVideoToDelete(null);
                      }}
                      onConfirm={handleConfirmDeleteVideo}
                      title="Delete Video Recording?"
                      description="Are you sure you want to delete this video recording? This will permanently remove the video from storage and disk."
                      confirmText="Delete Video"
                      isLoading={isDeletingVideo}
                    />
                    <DeleteConfirmationModal
                      isOpen={isBulkDeleteModalOpen}
                      onClose={() => setIsBulkDeleteModalOpen(false)}
                      onConfirm={handleConfirmBulkDelete}
                      title={`Delete ${selectedIds.length} Screenshot${selectedIds.length === 1 ? '' : 's'}?`}
                      description={`This will permanently remove ${selectedIds.length} selected screenshot${selectedIds.length === 1 ? '' : 's'} from the database and disk.`}
                      confirmText="Delete All"
                      isLoading={isBulkDeleting}
                    />
                  </>
                );
}