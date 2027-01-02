'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Upload, X, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface MediaUploaderProps {
  label: string;
  folder: 'products' | 'brands' | 'categories' | 'blogs' | 'hero';
  currentValue: string;
  onChange: (url: string) => void;
  required?: boolean;
  acceptTypes?: string;
  maxSizeMB?: number;
  helpText?: string;
}

export default function MediaUploader({
  label,
  folder,
  currentValue,
  onChange,
  required = false,
  acceptTypes = 'image/*,video/*',
  maxSizeMB = 50,
  helpText,
}: MediaUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string>(currentValue);
  const [dragActive, setDragActive] = useState(false);

  React.useEffect(() => {
    setPreview(currentValue);
  }, [currentValue]);

  const supabase = createClient();

  const isVideo = (url: string) => /\.(mp4|webm|ogg)$/i.test(url) || url.includes('video');

  const handleUpload = async (file: File) => {
    if (!file) return;

    const ALLOWED_TYPES = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'video/mp4',
      'video/webm',
    ];
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Please upload a JPG, PNG, GIF, WebP, MP4, or WebM file.');
      return;
    }

    if (file.size > maxSizeMB * 1024 * 1024) {
      toast.error(`This file is too large. Please keep it under ${maxSizeMB} MB.`);
      return;
    }

    try {
      setUploading(true);
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
      const filePath = `${folder}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('media')
        .upload(filePath, file, { cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from('media').getPublicUrl(filePath);

      setPreview(publicUrl);
      onChange(publicUrl);
    } catch {
      toast.error('Could not upload this file. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) handleUpload(e.target.files[0]);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) handleUpload(e.dataTransfer.files[0]);
  };

  const handleRemove = () => {
    setPreview('');
    onChange('');
  };

  return (
    <div className="flex flex-col space-y-1.5 w-full">
      <div>
        <label className="text-xs font-medium text-[#1C1917]">
          {label} {required && '*'}
        </label>
        {helpText && <p className="text-xs text-[#68625B] mt-0.5">{helpText}</p>}
      </div>

      {preview ? (
        <div className="relative border border-[#E8E2DA] rounded-lg overflow-hidden bg-[#FAF9F7] h-40 flex items-center justify-center group">
          {isVideo(preview) ? (
            <video src={preview} className="h-full w-full object-contain" muted autoPlay loop />
          ) : (
            <img src={preview} alt="Preview" className="h-full w-full object-contain" />
          )}
          <div className="absolute inset-0 bg-[#1C1917]/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center z-10">
            <button
              type="button"
              onClick={handleRemove}
              className="p-2 bg-rose-700 hover:bg-rose-800 text-white rounded-full shadow-md transition-colors cursor-pointer"
              aria-label="Remove file"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`relative border-2 border-dashed rounded-lg h-36 flex flex-col items-center justify-center p-4 transition-colors ${
            dragActive
              ? 'border-[#8F6E47] bg-[#F5EFE6]/50'
              : 'border-[#E8E2DA] bg-[#FAF9F7] hover:border-[#8F6E47]/60'
          }`}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-2 text-[#68625B]">
              <Loader2 size={22} className="animate-spin text-[#8F6E47]" />
              <span className="text-xs font-medium">Uploading…</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 text-center">
              <Upload size={20} className="text-[#68625B] mb-0.5" />
              <span className="text-sm font-medium text-[#1C1917]">
                Drop a file here or <span className="text-[#785B38] underline">choose file</span>
              </span>
              <span className="text-xs text-[#68625B]">Up to {maxSizeMB} MB</span>
            </div>
          )}
          <input
            type="file"
            accept={acceptTypes}
            onChange={handleFileChange}
            disabled={uploading}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-20"
          />
        </div>
      )}
      <input type="hidden" value={preview} required={required} />
    </div>
  );
}
