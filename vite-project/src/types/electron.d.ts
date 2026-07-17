export interface ElectronAPI {
  // File operations
  showSaveDialog: (options: any) => Promise<{ canceled: boolean; filePath?: string }>;
  showOpenDialog: (options: any) => Promise<{ canceled: boolean; filePaths: string[] }>;
  writeFile: (filePath: string, data: string) => Promise<{ success: boolean; error?: string }>;
  writeBinaryFile: (filePath: string, base64Data: string) => Promise<{ success: boolean; error?: string }>;
  openFile: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  
  // Menu event listeners
  onMenuSave: (callback: () => void) => void;
  onMenuExportPdf: (callback: () => void) => void;
  onFileOpened: (callback: (event: any, filePath: string) => void) => void;
  onCephFileOpened: (callback: (event: any, filePath: string) => void) => void;
  
  // Remove listeners
  removeAllListeners: (channel: string) => void;
  
  // Platform detection
  platform: string;
  isElectron: boolean;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};