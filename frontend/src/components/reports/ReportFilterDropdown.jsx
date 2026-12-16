import React, { useState, useRef, useEffect } from 'react';
import { Plus, ChevronRight, User, Users, X, Check } from 'lucide-react';
import { useRealTime } from '../../hooks/RealTimeContext';

export function ReportFilterDropdown({
    selectedEmployees = [],
    selectedTeams = [],
    onChangeEmployees,
    onChangeTeams
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [activeMenu, setActiveMenu] = useState('main'); // 'main' | 'Employee' | 'Teams'
    const dropdownRef = useRef(null);
    const { employees, teams } = useRealTime();

    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
                setActiveMenu('main');
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const toggleEmployee = (id) => {
        if (!onChangeEmployees) return;
        if (selectedEmployees.includes(id)) {
            onChangeEmployees(selectedEmployees.filter((item) => item !== id));
        } else {
            onChangeEmployees([...selectedEmployees, id]);
        }
    };

    const toggleTeam = (id) => {
        if (!onChangeTeams) return;
        if (selectedTeams.includes(id)) {
            onChangeTeams(selectedTeams.filter((item) => item !== id));
        } else {
            onChangeTeams([...selectedTeams, id]);
        }
    };

    const clearFilters = (e) => {
        e.stopPropagation();
        onChangeEmployees?.([]);
        onChangeTeams?.([]);
    };

    const totalSelected = selectedEmployees.length + selectedTeams.length;

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={`h-8 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 rounded-lg border transition-all cursor-pointer ${
                    totalSelected > 0
                        ? 'bg-[#30382B] border-[#30382B] text-[#FDFBF7]'
                        : 'bg-[#EEE8DD] dark:bg-[#252B20] border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF]'
                }`}
            >
                <Plus size={12} className={totalSelected > 0 ? 'text-[#D3B98D]' : 'text-[#777367]'} />
                <span>{totalSelected > 0 ? `Filter (${totalSelected})` : 'Filter'}</span>
                {totalSelected > 0 && (
                    <X size={12} className="ml-0.5 text-[#D3B98D] hover:text-white" onClick={clearFilters} />
                )}
            </button>

            {isOpen && (
                <div className="absolute top-full right-0 mt-2 w-64 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl shadow-warm-lg border border-[#D6CDBC] dark:border-[#384232] z-[100] py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                    {activeMenu === 'main' ? (
                        <>
                            <div className="px-4 py-2 text-[10px] font-semibold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider border-b border-[#D6CDBC] dark:border-[#384232] mb-1 flex items-center justify-between">
                                <span>Filter By</span>
                                {totalSelected > 0 && (
                                    <button
                                        type="button"
                                        onClick={clearFilters}
                                        className="text-[10px] font-bold text-[#B9955B] hover:underline cursor-pointer"
                                    >
                                        Clear all
                                    </button>
                                )}
                            </div>
                            <button
                                type="button"
                                className="w-full text-left px-4 py-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] dark:hover:bg-[#1E2419] transition-colors flex items-center justify-between cursor-pointer"
                                onClick={() => setActiveMenu('Employee')}
                            >
                                <div className="flex items-center gap-2.5">
                                    <User size={14} className="text-[#B9955B]" />
                                    <span>Employees</span>
                                    {selectedEmployees.length > 0 && (
                                        <span className="px-1.5 py-0.5 rounded-full bg-[#30382B] text-[#FDFBF7] text-[10px]">
                                            {selectedEmployees.length}
                                        </span>
                                    )}
                                </div>
                                <ChevronRight size={14} className="text-[#777367]" />
                            </button>
                            <button
                                type="button"
                                className="w-full text-left px-4 py-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] dark:hover:bg-[#1E2419] transition-colors flex items-center justify-between cursor-pointer"
                                onClick={() => setActiveMenu('Teams')}
                            >
                                <div className="flex items-center gap-2.5">
                                    <Users size={14} className="text-[#B9955B]" />
                                    <span>Teams</span>
                                    {selectedTeams.length > 0 && (
                                        <span className="px-1.5 py-0.5 rounded-full bg-[#30382B] text-[#FDFBF7] text-[10px]">
                                            {selectedTeams.length}
                                        </span>
                                    )}
                                </div>
                                <ChevronRight size={14} className="text-[#777367]" />
                            </button>
                        </>
                    ) : activeMenu === 'Employee' ? (
                        <>
                            <div className="flex items-center justify-between px-3 py-1 mb-1 border-b border-[#D6CDBC] dark:border-[#384232] pb-2">
                                <div className="flex items-center gap-2">
                                    <button type="button" onClick={() => setActiveMenu('main')} className="p-1 hover:bg-[#E5DDCF] dark:hover:bg-[#1E2419] rounded-lg text-[#777367] cursor-pointer">
                                        <ChevronRight size={14} className="rotate-180" />
                                    </button>
                                    <span className="text-[10px] font-semibold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider">Select Employees</span>
                                </div>
                                {selectedEmployees.length > 0 && (
                                    <button type="button" onClick={() => onChangeEmployees?.([])} className="text-[10px] font-bold text-[#B9955B] hover:underline cursor-pointer">
                                        Reset
                                    </button>
                                )}
                            </div>
                            <div className="max-h-60 overflow-y-auto">
                                {employees.map((emp) => {
                                    const checked = selectedEmployees.includes(emp.id);
                                    return (
                                        <button
                                            type="button"
                                            key={emp.id}
                                            className={`w-full text-left px-4 py-2 text-xs font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                                checked
                                                    ? 'text-[#30382B] dark:text-[#D3B98D] bg-[#E5DDCF] dark:bg-[#1E2419] font-semibold'
                                                    : 'text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] dark:hover:bg-[#1E2419]'
                                            }`}
                                            onClick={() => toggleEmployee(emp.id)}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className="h-5 w-5 rounded-full bg-[#D6CDBC] overflow-hidden shrink-0">
                                                    <img src={emp.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(emp.name || 'U')}`} alt="" className="h-full w-full object-cover" />
                                                </div>
                                                <span className="truncate">{emp.name}</span>
                                            </div>
                                            <span className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${checked ? 'bg-[#30382B] border-[#30382B] text-white' : 'border-[#B8B3A7]'}`}>
                                                {checked && <Check size={11} />}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="flex items-center justify-between px-3 py-1 mb-1 border-b border-[#D6CDBC] dark:border-[#384232] pb-2">
                                <div className="flex items-center gap-2">
                                    <button type="button" onClick={() => setActiveMenu('main')} className="p-1 hover:bg-[#E5DDCF] dark:hover:bg-[#1E2419] rounded-lg text-[#777367] cursor-pointer">
                                        <ChevronRight size={14} className="rotate-180" />
                                    </button>
                                    <span className="text-[10px] font-semibold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider">Select Teams</span>
                                </div>
                                {selectedTeams.length > 0 && (
                                    <button type="button" onClick={() => onChangeTeams?.([])} className="text-[10px] font-bold text-[#B9955B] hover:underline cursor-pointer">
                                        Reset
                                    </button>
                                )}
                            </div>
                            <div className="max-h-60 overflow-y-auto">
                                {teams.map((team) => {
                                    const checked = selectedTeams.includes(team.id);
                                    return (
                                        <button
                                            type="button"
                                            key={team.id}
                                            className={`w-full text-left px-4 py-2 text-xs font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                                checked
                                                    ? 'text-[#30382B] dark:text-[#D3B98D] bg-[#E5DDCF] dark:bg-[#1E2419] font-semibold'
                                                    : 'text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] dark:hover:bg-[#1E2419]'
                                            }`}
                                            onClick={() => toggleTeam(team.id)}
                                        >
                                            <span className="truncate">{team.name}</span>
                                            <span className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${checked ? 'bg-[#30382B] border-[#30382B] text-white' : 'border-[#B8B3A7]'}`}>
                                                {checked && <Check size={11} />}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
