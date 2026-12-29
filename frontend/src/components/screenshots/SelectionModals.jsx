import React, { useState, memo } from 'react';
import { Trash2, Search, CheckCircle2, X, RefreshCw, Check } from 'lucide-react';
import { cn } from './screenshotHelpers';


            // --- Generic Selection Modal (Reusable for all filters) ---
            export const GenericSelectionModal = memo(({
              isOpen,
              onClose,
              title,
              items,
              selectedIds,
              onSelectionChange,
              placeholder = "Search",
              emptyMessage = "No available item"
            }) => {
  const [searchQuery, setSearchQuery] = useState('');
            const [tempSelected, setTempSelected] = useState(selectedIds);

  const filteredItems = items.filter(item =>
            item.name.toLowerCase().includes(searchQuery.toLowerCase())
            );

  const handleSelectAll = () => {
              setTempSelected(items.map(i => i.id));
  };

  const handleRemoveAll = () => {
              setTempSelected([]);
  };

  const handleToggleItem = (itemId) => {
              setTempSelected(prev =>
                prev.includes(itemId)
                  ? prev.filter(id => id !== itemId)
                  : [...prev, itemId]
              );
  };

  const handleDone = () => {
              onSelectionChange(tempSelected);
            onClose();
  };

  const handleCancel = () => {
              setTempSelected(selectedIds);
            onClose();
  };

            if (!isOpen) return null;

            return (
            <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/60 backdrop-blur-sm animate-fade-in">
              <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-scale-in border border-slate-200 dark:border-slate-800">
                <div className="flex flex-col md:flex-row h-[500px]">
                  {/* Left Panel - Available Items */}
                  <div className="flex-1 border-r border-slate-200 dark:border-slate-800 flex flex-col">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-[#fcfdfe] dark:bg-slate-800/50">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">{title}</span>
                      </div>
                      <button
                        onClick={handleSelectAll}
                        className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 transition-colors"
                      >
                        Select all
                      </button>
                    </div>
                    <div className="p-3">
                      <div className="relative">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder={placeholder}
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-4 py-2 bg-slate-100 dark:bg-slate-800 border-0 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-primary-500/10 dark:focus:ring-primary-500/20"
                        />
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2">
                      {filteredItems.length > 0 ? (
                        <div className="space-y-1">
                          {filteredItems.map(item => (
                            <button
                              key={item.id}
                              onClick={() => handleToggleItem(item.id)}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-left",
                                tempSelected.includes(item.id)
                                  ? "bg-primary-50 dark:bg-primary-500/10 border border-primary-200 dark:border-primary-500/20"
                                  : "hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent"
                              )}
                            >
                              <div className={cn(
                                "h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold",
                                tempSelected.includes(item.id)
                                  ? "bg-primary-600 dark:bg-primary-500 text-white"
                                  : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400"
                              )}>
                                {item.name.charAt(0)}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-slate-700 dark:text-slate-300 truncate">{item.name}</p>
                              </div>
                              {tempSelected.includes(item.id) && (
                                <Check size={16} className="text-primary-600 dark:text-primary-400 flex-shrink-0" />
                              )}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center h-full text-center p-4">
                          <div className="h-16 w-16 mb-3">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-600">
                              <circle cx="12" cy="12" r="10" strokeWidth="1.5" />
                              <path d="M12 6v6l4 2" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                          </div>
                          <p className="text-sm font-bold text-slate-400 dark:text-slate-500">{emptyMessage}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Panel - Selected Items */}
                  <div className="flex-1 flex flex-col bg-[#fcfdfe] dark:bg-slate-800/30">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 size={16} className="text-slate-400 dark:text-slate-500" />
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">SELECTED</span>
                      </div>
                      <button
                        onClick={handleRemoveAll}
                        className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 transition-colors"
                      >
                        Remove all
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2">
                      {tempSelected.length > 0 ? (
                        <div className="space-y-1">
                          {items.filter(i => tempSelected.includes(i.id)).map(item => (
                            <button
                              key={item.id}
                              onClick={() => handleToggleItem(item.id)}
                              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-all text-left bg-white dark:bg-slate-900 shadow-sm"
                            >
                              <div className="h-8 w-8 rounded-full bg-primary-600 dark:bg-primary-500 text-white flex items-center justify-center text-xs font-bold">
                                {item.name.charAt(0)}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-slate-700 dark:text-slate-300 truncate">{item.name}</p>
                              </div>
                              <X size={16} className="text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors flex-shrink-0" />
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center h-full text-center p-4">
                          <p className="text-sm font-bold text-slate-400 dark:text-slate-500">No available {title.toLowerCase()}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-[#fcfdfe] dark:bg-slate-800/50 flex justify-end gap-3">
                  <button
                    onClick={handleCancel}
                    className="px-6 py-2.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 rounded-xl text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDone}
                    className="px-6 py-2.5 bg-primary-600 dark:bg-primary-500 text-white rounded-xl text-sm font-bold hover:bg-primary-700 dark:hover:bg-primary-600 transition-all shadow-lg shadow-primary-600/20 dark:shadow-primary-500/20"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
            );
});

            GenericSelectionModal.displayName = 'GenericSelectionModal';


            export const DeleteConfirmationModal = ({
              isOpen,
              onClose,
              onConfirm,
              isEmployee,
              title,
              description,
              confirmText = "Delete",
              isLoading = false
            }) => {
  if (!isOpen) return null;
            return (
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm animate-fade-in">
              <div className="bg-[#FBF9F5] dark:bg-[#1E2419] w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-scale-in border border-[#D6CDBC] dark:border-[#384232] p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="h-12 w-12 rounded-full bg-rose-100 dark:bg-rose-500/10 flex items-center justify-center text-rose-600 dark:text-rose-400 flex-shrink-0">
                    <Trash2 size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white">
                      {title || "Delete Screenshot?"}
                    </h3>
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      {description || (isEmployee
                        ? "This will hide it from your view, but it may still be visible to admins."
                        : "This will permanently remove the item from the database and disk.")}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-3 translate-y-2">
                  <button
                    onClick={onClose}
                    disabled={isLoading}
                    className="px-4 py-2 border border-[#D6CDBC] dark:border-[#384232] bg-white dark:bg-[#252B20] text-slate-700 dark:text-slate-300 rounded-xl text-sm font-bold hover:bg-slate-50 dark:hover:bg-[#2A3125] transition-all disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={onConfirm}
                    disabled={isLoading}
                    className="px-6 py-2 bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-rose-500/20 active:scale-95 transition-all flex items-center gap-2"
                  >
                    {isLoading && <RefreshCw size={16} className="animate-spin" />}
                    <span>{confirmText}</span>
                  </button>
                </div>
              </div>
            </div>
            );
};
