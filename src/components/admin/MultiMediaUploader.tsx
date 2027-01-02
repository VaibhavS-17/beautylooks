'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Upload, X, Star, Loader2, Film, ArrowLeft, ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface MultiMediaUploaderProps {
  label: string;
  folder: 'products' | 'brands' | 'categories' | 'blogs' | 'hero';
  currentValues: string[];
  onChange: (urls: string[]) => void;
  maxFiles?: number;
  acceptVideo?: boolean;
  required?: boolean;
}

export default function MultiMediaUploader({
  label,
  folder,
  currentValues = [],
  onChange,
  maxFiles = 8,
  acceptVideo = true,
  required = false,
}: MultiMediaUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const supabase = createClient();

  const handleUploadFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    if (currentValues.length + fileArray.length > maxFiles) {
      toast.error(`You can upload up to ${maxFiles} photos or videos.`);
      return;
    }

    setUploading(true);
    const uploadedUrls: string[] = [...currentValues];

    try {
      const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
      const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'];

      for (let i = 0; i < fileArray.length; i++) {
        const file = fileArray[i];
        const isVideo = file.type.startsWith('video/');

        if (isVideo && (!acceptVideo || !ALLOWED_VIDEO_TYPES.includes(file.type))) {
          toast.error(`${file.name} is not a supported video format (use MP4 or WebM).`);
          continue;
        }

        if (!isVideo && !ALLOWED_IMAGE_TYPES.includes(file.type)) {
          toast.error(`${file.name} is not a supported image format.`);
          continue;
        }

        const maxSize = isVideo ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
        if (file.size > maxSize) {
          toast.error(`${file.name} is too large (max ${isVideo ? '50 MB' : '10 MB'}).`);
          continue;
        }

        setUploadProgress(`Uploading ${i + 1} of ${fileArray.length}…`);

        const fileExt = file.name.split('.').pop();
        const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
        const filePath = `${folder}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('media')
          .upload(filePath, file, { cacheControl: '3600', upsert: false });

        if (uploadError) {
          console.error('Media upload error:', uploadError.message);
          toast.error(`Could not upload ${file.name}. Please try again.`);
          continue;
        }

        const {
          data: { publicUrl },
        } = supabase.storage.from('media').getPublicUrl(filePath);

        uploadedUrls.push(publicUrl);
      }

      onChange(uploadedUrls);
    } catch {
      toast.error('Upload failed. Please try again.');
    } finally {
      setUploading(false);
      setUploadProgress('');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) handleUploadFiles(e.target.files);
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
    if (e.dataTransfer.files) handleUploadFiles(e.dataTransfer.files);
  };

  const handleRemove = (indexToRemove: number) => {
    onChange(currentValues.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSetPrimary = (indexToPrimary: number) => {
    if (indexToPrimary === 0) return;
    const item = currentValues[indexToPrimary];
    onChange([item, ...currentValues.filter((_, idx) => idx !== indexToPrimary)]);
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= currentValues.length) return;
    const updated = [...currentValues];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    onChange(updated);
  };

  return (
    <div className="flex flex-col space-y-3 w-full">
      <div className="flex justify-between items-center gap-2">
        <label className="text-xs font-medium text-[#1C1917]">
          {label} {required && '*'}
        </label>
        <span className="text-xs text-[#68625B]">
          {currentValues.length}/{maxFiles} · First photo is the main photo
        </span>
      </div>

      {currentValues.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {currentValues.map((url, idx) => {
            const isVideo = /\.(mp4|webm|ogg)$/i.test(url);
            const isPrimary = idx === 0;

            return (
              <div
                key={`${url}-${idx}`}
                className={`relative group border rounded-lg overflow-hidden bg-[#FAF9F7] aspect-square flex items-center justify-center ${
                  isPrimary ? 'ring-2 ring-[#8F6E47] border-[#8F6E47]' : 'border-[#E8E2DA]'
                }`}
              >
                {isVideo ? (
                  <div className="relative w-full h-full bg-[#1C1917] flex items-center justify-center">
                    <video src={url} className="w-full h-full object-cover opacity-80" />
                    <Film size={22} className="absolute text-white" />
                  </div>
                ) : (
                  <img src={url} alt={`Media ${idx + 1}`} className="w-full h-full object-cover" />
                )}

                <div className="absolute top-1.5 left-1.5 flex gap-1 z-10">
                  {isPrimary && (
                    <span className="bg-[#8F6E47] text-white text-[10px] font-medium px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                      <Star size={10} className="fill-white" /> Main
                    </span>
                  )}
                  {isVideo && (
                    <span className="bg-[#1C1917]/75 text-white text-[10px] font-medium px-1.5 py-0.5 rounded">
                      Video
                    </span>
                  )}
                </div>

                <div className="absolute inset-0 bg-[#1C1917]/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2 z-20">
                  <div className="flex justify-between items-center w-full">
                    {!isPrimary ? (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(idx)}
                        className="p-1.5 bg-white/25 hover:bg-[#8F6E47] text-white rounded-md cursor-pointer"
                        title="Set as main photo"
                      >
                        <Star size={13} />
                      </button>
                    ) : (
                      <div />
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      className="p-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-md cursor-pointer"
                      title="Remove"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  {currentValues.length > 1 && (
                    <div className="flex justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleMove(idx, idx - 1)}
                        disabled={idx === 0}
                        className="p-1 bg-white/25 hover:bg-white/40 disabled:opacity-30 text-white rounded cursor-pointer"
                        title="Move left"
                      >
                        <ArrowLeft size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, idx + 1)}
                        disabled={idx === currentValues.length - 1}
                        className="p-1 bg-white/25 hover:bg-white/40 disabled:opacity-30 text-white rounded cursor-pointer"
                        title="Move right"
                      >
                        <ArrowRight size={12} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {currentValues.length < maxFiles && (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`relative border-2 border-dashed rounded-lg ${
            currentValues.length > 0 ? 'h-24' : 'h-32'
          } flex flex-col items-center justify-center p-3 transition-colors ${
            dragActive
              ? 'border-[#8F6E47] bg-[#F5EFE6]/50'
              : 'border-[#E8E2DA] bg-[#FAF9F7] hover:border-[#8F6E47]/60'
          }`}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-1.5 text-[#68625B]">
              <Loader2 size={20} className="animate-spin text-[#8F6E47]" />
              <span className="text-xs font-medium">{uploadProgress}</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 text-center">
              <Upload size={18} className="text-[#68625B]" />
              <span className="text-sm font-medium text-[#1C1917]">
                {currentValues.length > 0 ? 'Add more photos or videos' : 'Drop photos or videos here'}
              </span>
              <span className="text-xs text-[#68625B]">
                JPG, PNG, WebP{acceptVideo ? ', MP4, WebM' : ''}
              </span>
            </div>
          )}
          <input
            type="file"
            accept={`image/*${acceptVideo ? ',video/mp4,video/webm' : ''}`}
            multiple
            onChange={handleFileChange}
            disabled={uploading}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          />
        </div>
      )}

      <input type="hidden" name="images" value={JSON.stringify(currentValues)} />
    </div>
  );
}
