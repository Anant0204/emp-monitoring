import React, { useState, useRef } from 'react';
import { useAuthStore } from '../../store/authStore';
import authService from '../../services/authService';
import { ShieldCheck, Lock, KeyRound, AlertTriangle, Eye, EyeOff, Camera, Trash2 } from 'lucide-react';

// Shrinks a chosen picture to a 256 x 256 JPEG so it stays small (well under the 60 KB the server accepts)
const MAX_PHOTO_CHARS = 55000;
const shrinkPicture = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        const side = Math.min(img.width, img.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        URL.revokeObjectURL(url);
        let out = '';
        for (const q of [0.85, 0.7, 0.55, 0.4]) {
            out = canvas.toDataURL('image/jpeg', q);
            if (out.length <= MAX_PHOTO_CHARS) return resolve(out);
        }
        reject(new Error('This picture is too detailed. Please choose a simpler one.'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file could not be read as a picture.')); };
    img.src = url;
});

export function PersonalInfoTab() {
    const { user: authUser, setSession } = useAuthStore();
    const activeUser = authUser || {};
    
    const [formData, setFormData] = useState({
        name: activeUser.fullName || activeUser.name || '',
        email: activeUser.email || '',
        currentPassword: '',
        newPassword: '',
        retypePassword: ''
    });
    const [status, setStatus] = useState({ loading: false, error: '', success: '' });
    const [showPasswords, setShowPasswords] = useState({ current: false, new: false, retype: false });
    const [avatarPreview, setAvatarPreview] = useState(activeUser.avatar || null);
    const fileInput = useRef(null);
    const avatarChanged = (avatarPreview || null) !== (activeUser.avatar || null);

    const handlePickPhoto = async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
            setStatus({ loading: false, error: 'Please choose a PNG, JPG or WebP picture.', success: '' });
            return;
        }
        if (file.size > 8 * 1024 * 1024) {
            setStatus({ loading: false, error: 'The picture is larger than 8 MB.', success: '' });
            return;
        }
        try {
            setAvatarPreview(await shrinkPicture(file));
            setStatus({ loading: false, error: '', success: '' });
        } catch (err) {
            setStatus({ loading: false, error: err.message, success: '' });
        }
    };

    const isDirty = formData.name !== (activeUser.fullName || activeUser.name) || formData.email !== activeUser.email || formData.newPassword.length > 0 || avatarChanged;
    const isPasswordMatch = formData.newPassword === formData.retypePassword;
    const canSave = isDirty && (formData.newPassword.length === 0 || isPasswordMatch);

    const handleSave = async () => {
        setStatus({ loading: true, error: '', success: '' });
        try {
            // Update Profile if changed
            if (formData.name !== (activeUser.fullName || activeUser.name) || formData.email !== activeUser.email || avatarChanged) {
                const res = await authService.updateProfile({ 
                    name: formData.name, 
                    email: formData.email,
                    avatar: avatarPreview
                });
                if (res.success) {
                    setSession({ 
                        ...authUser, 
                        fullName: formData.name, 
                        name: formData.name, // Ensure 'name' is also updated for header
                        email: formData.email,
                        avatar: avatarPreview
                    });
                }
            }

            // Change Password if provided
            if (formData.newPassword) {
                if (!formData.currentPassword) {
                    throw new Error('Current password is required to change password');
                }
                await authService.changePassword(formData.currentPassword, formData.newPassword);
            }

            setStatus({ loading: false, error: '', success: 'Changes saved successfully!' });
            setFormData(prev => ({ ...prev, currentPassword: '', newPassword: '', retypePassword: '' }));
        } catch (err) {
            setStatus({ loading: false, error: err.response?.data?.message || err.message, success: '' });
        }
    };

    return (
        <div className="max-w-2xl space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Personal Info Section */}
            <section className="space-y-3">
                <div>
                    <h2 className="font-serif text-base font-semibold text-[#29291F] dark:text-[#F5F1E9]">Personal Info</h2>
                    <p className="text-xs font-medium text-[#777367] dark:text-[#B8B3A7]">Update your basic profile information and security credentials.</p>
                </div>

                <div className="space-y-3 bg-[#FBF9F5] dark:bg-[#252B20] p-4 sm:p-5 rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs">
                    {/* Avatar Display */}
                    <div className="flex items-center gap-4 pb-3 border-b border-[#E5DED2] dark:border-[#384232]">
                        <div className="relative">
                            {avatarPreview ? (
                                <img src={avatarPreview} alt="Avatar" className="h-12 w-12 rounded-full object-cover border-2 border-[#B9955B]" />
                            ) : (
                                <div className="h-12 w-12 rounded-full bg-[#EEE8DD] dark:bg-[#1E2419] text-[#B9955B] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-base font-bold">
                                    {(formData.name || '??').substring(0, 2).toUpperCase()}
                                </div>
                            )}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">{formData.name || 'User'}</p>
                            <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] truncate">{formData.email}</p>
                            <div className="mt-1.5 flex items-center gap-2">
                                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePickPhoto} className="hidden" />
                                <button type="button" onClick={() => fileInput.current && fileInput.current.click()}
                                    className="h-7 px-2.5 rounded-lg border border-[#B9955B] text-[#8A6A33] dark:text-[#D3B98D] hover:bg-[#B9955B]/10 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                                    <Camera size={12} /> {avatarPreview ? 'Change photo' : 'Upload photo'}
                                </button>
                                {avatarPreview && (
                                    <button type="button" onClick={() => setAvatarPreview(null)}
                                        className="h-7 px-2.5 rounded-lg text-[11px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 inline-flex items-center gap-1.5 cursor-pointer">
                                        <Trash2 size={12} /> Remove
                                    </button>
                                )}
                            </div>
                            {avatarChanged && <p className="mt-1 text-[10px] text-[#777367] dark:text-[#B8B3A7]">Click Save Changes to apply the new photo.</p>}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label className="text-[11px] font-bold text-[#29291F] dark:text-[#E2E8DE]">Full Name</label>
                            <input
                                type="text"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                className="w-full h-9 px-3 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-lg text-xs font-medium outline-none focus:border-[#B9955B] text-[#29291F] dark:text-[#F5F1E9] transition-colors"
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="text-[11px] font-bold text-[#29291F] dark:text-[#E2E8DE]">Email Address</label>
                            <input
                                type="email"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                className="w-full h-9 px-3 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-lg text-xs font-medium outline-none focus:border-[#B9955B] text-[#29291F] dark:text-[#F5F1E9] transition-colors"
                            />
                        </div>
                    </div>

                        <>
                            <div className="space-y-1 pt-1">
                                <label className="text-[11px] font-bold text-[#29291F] dark:text-[#E2E8DE]">Current Password</label>
                                <div className="relative">
                                    <input
                                        type={showPasswords.current ? "text" : "password"}
                                        placeholder="Required to change password"
                                        value={formData.currentPassword}
                                        onChange={(e) => setFormData({ ...formData, currentPassword: e.target.value })}
                                        className="w-full h-9 px-3 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-lg text-xs font-medium outline-none focus:border-[#B9955B] text-[#29291F] dark:text-[#F5F1E9] transition-colors"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPasswords(prev => ({ ...prev, current: !prev.current }))}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]"
                                    >
                                        {showPasswords.current ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#29291F] dark:text-[#E2E8DE]">New Password</label>
                                    <div className="relative">
                                        <input
                                            type={showPasswords.new ? "text" : "password"}
                                            placeholder="Enter your new password"
                                            value={formData.newPassword}
                                            onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                                            className="w-full h-9 px-3 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-lg text-xs font-medium outline-none focus:border-[#B9955B] text-[#29291F] dark:text-[#F5F1E9] transition-colors"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPasswords(prev => ({ ...prev, new: !prev.new }))}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]"
                                        >
                                            {showPasswords.new ? <EyeOff size={15} /> : <Eye size={15} />}
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#29291F] dark:text-[#E2E8DE]">Retype New Password</label>
                                    <div className="relative">
                                        <input
                                            type={showPasswords.retype ? "text" : "password"}
                                            placeholder="Retype your new password"
                                            value={formData.retypePassword}
                                            onChange={(e) => setFormData({ ...formData, retypePassword: e.target.value })}
                                            className={`w-full h-9 px-3 bg-[#F5F1E9] dark:bg-[#1E2419] border rounded-lg text-xs font-medium outline-none transition-colors text-[#29291F] dark:text-[#F5F1E9] ${
                                                formData.newPassword && !isPasswordMatch ? 'border-red-500' : 'border-[#D6CDBC] dark:border-[#384232] focus:border-[#B9955B]'
                                            }`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPasswords(prev => ({ ...prev, retype: !prev.retype }))}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]"
                                        >
                                            {showPasswords.retype ? <EyeOff size={15} /> : <Eye size={15} />}
                                        </button>
                                    </div>
                                    {formData.newPassword && !isPasswordMatch && (
                                        <p className="text-[11px] text-red-500 font-bold flex items-center gap-1 mt-1"><AlertTriangle size={11} /> Passwords do not match</p>
                                    )}
                                </div>
                            </div>
                        </>

                    {status.error && (
                        <p className="text-xs text-red-500 font-bold mt-1">{status.error}</p>
                    )}
                    {status.success && (
                        <p className="text-xs text-emerald-500 font-bold mt-1">{status.success}</p>
                    )}

                    <div className="pt-2">
                        <button
                            onClick={handleSave}
                            disabled={!canSave || status.loading}
                            className={`h-8 px-4 rounded-lg text-xs font-semibold transition-all shadow-warm-xs cursor-pointer ${
                                canSave && !status.loading
                                    ? 'bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] text-white' 
                                    : 'bg-[#EEE8DD] text-[#777367] dark:bg-[#1E2419] dark:text-[#777367] cursor-not-allowed'
                            }`}
                        >
                            {status.loading ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </div>
            </section>
        </div>
    );
}
