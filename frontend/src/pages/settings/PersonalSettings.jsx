import React, { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { ChevronLeft } from 'lucide-react';
import { PersonalInfoTab } from '../../components/settings/PersonalInfoTab';
import { LocalizationTab } from '../../components/settings/LocalizationTab';

export function PersonalSettings() {
    const navigate = useNavigate();
    const { role } = useAuthStore();
    const rolePath = role ? `/${role.toLowerCase()}` : '/admin';
    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate(`${rolePath}/settings`);
        }
    };
    const [searchParams, setSearchParams] = useSearchParams();
    const currentTab = searchParams.get('tab') || 'info';

    const handleTabChange = (tab) => {
        setSearchParams({ tab });
    };

    return (
        <div className="min-h-screen bg-[#fcfdfe] dark:bg-slate-950 pb-8 px-3 sm:px-5 lg:px-6 relative">
            <button
                onClick={handleBack}
                aria-label="Back"
                className="mt-3 mb-2 sm:mb-0 sm:mt-0 sm:absolute sm:left-4 sm:top-3 h-8 w-8 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs group cursor-pointer z-10"
            >
                <ChevronLeft size={16} className="group-hover:-translate-x-0.5 transition-transform text-[#B9955B]" />
            </button>
            <div className="sm:pl-12 pt-3 pb-0 mb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                <h1 className="font-serif text-2xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Personal Settings</h1>

                {/* Tabs */}
                <div className="flex items-center gap-6 mt-2.5">
                    <button
                        onClick={() => handleTabChange('info')}
                        className={`pb-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${currentTab === 'info'
                                ? 'border-[#B9955B] text-[#29291F] dark:border-[#D3B98D] dark:text-[#F5F1E9]'
                                : 'border-transparent text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]'
                            }`}
                    >
                        Info
                    </button>
                </div>
            </div>

            <div className="mt-3 sm:pl-12">
                {currentTab === 'info' ? <PersonalInfoTab /> : <LocalizationTab />}
            </div>
        </div>
    );
}
