import { createContext, useContext } from 'react';

/** 顯示短暫的提示訊息；由頁面提供實作，沒有提供時不做任何事 */
export const ToastContext = createContext<(message: string) => void>(() => {});

export const useToast = () => useContext(ToastContext);
