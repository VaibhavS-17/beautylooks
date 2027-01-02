'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import BlogsTab from '../tabs/BlogsTab';
import { deleteBlog, createBlog, updateBlog } from '@/app/actions/adminActions';

interface BlogItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  cover_image: string | null;
  is_published: boolean;
  published_at: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  primary_keyword?: string | null;
  related_category_slug?: string | null;
}

export default function BlogsClient({ initialBlogs }: { initialBlogs: BlogItem[] }) {
  const router = useRouter();
  const [blogs, setBlogs] = useState<BlogItem[]>(initialBlogs);
  const [deletingBlogId, setDeletingBlogId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    setBlogs(initialBlogs);
  }, [initialBlogs]);

  const handleDeleteBlog = async (id: string) => {
    setDeletingBlogId(id);
    try {
      const res = await deleteBlog(id);
      if (res && res.error) {
        toast.error(res.error);
      } else {
        setBlogs((prev) => prev.filter((b) => b.id !== id));
        toast.success('Post deleted.');
        router.refresh();
      }
    } catch {
      toast.error('Could not delete this post. Please try again.');
    } finally {
      setDeletingBlogId(null);
    }
  };

  const handleBlogSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
    isEdit: boolean
  ): Promise<boolean> => {
    e.preventDefault();
    setLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const res = isEdit ? await updateBlog(formData) : await createBlog(formData);
      if (res && res.error) {
        toast.error(res.error);
        return false;
      }
      toast.success(isEdit ? 'Post updated.' : 'Post created.');
      router.refresh();
      return true;
    } catch {
      toast.error('Could not save this post. Please try again.');
      return false;
    } finally {
      setLoading(false);
    }
  };

  return (
    <div suppressHydrationWarning>
      <BlogsTab
        blogPosts={blogs}
        deletingBlogId={deletingBlogId}
        handleDeleteBlog={handleDeleteBlog}
        handleBlogSubmit={handleBlogSubmit}
        loading={loading}
      />
    </div>
  );
}
