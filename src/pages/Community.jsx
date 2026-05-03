import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Calendar, Tag, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getCommunityPosts } from "@/lib/api";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";

export default function Community() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState([]);
  const [selectedTag, setSelectedTag] = useState("");
  const [selectedPost, setSelectedPost] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getCommunityPosts({ tag: selectedTag || undefined })
      .then((response) => {
        if (alive) setPosts(response?.data || []);
      })
      .catch(() => {
        if (alive) setPosts([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedTag]);

  const tags = useMemo(
    () => Array.from(new Set(posts.flatMap((post) => post.tags || []))).slice(0, 12),
    [posts],
  );

  return (
    <div className="min-h-screen bg-[#f7f5ff] text-[#1e1633]">
      <header className="sticky top-0 z-20 border-b border-[#1e1633]/8 bg-white/90 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#1e1633]/10 bg-white"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <BlipOutWordmark className="scale-90" />
          <button
            onClick={() => navigate("/user-dashboard")}
            className="rounded-full bg-[#6c5ce7] px-4 py-2 text-sm font-semibold text-white"
          >
            Shop
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#6c5ce7]">
            Community
          </p>
          <h1 className="mt-2 text-3xl font-bold">What&apos;s new in your area</h1>
        </div>

        <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
          <button
            onClick={() => setSelectedTag("")}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${!selectedTag ? "bg-[#1e1633] text-white" : "bg-white text-[#6f7291]"}`}
          >
            All
          </button>
          {tags.map((tag) => (
            <button
              key={tag}
              onClick={() => setSelectedTag(tag)}
              className={`inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold ${selectedTag === tag ? "bg-[#6c5ce7] text-white" : "bg-white text-[#6f7291]"}`}
            >
              <Tag size={13} />
              {tag}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-center text-[#6f7291]">Loading updates...</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <article
                key={post.id}
                className="flex min-h-[250px] flex-col rounded-lg border border-[#1e1633]/8 bg-white p-5 shadow-sm"
              >
                {post.image_url ? (
                  <img src={post.image_url} alt="" className="mb-4 aspect-[16/9] rounded-md object-cover" />
                ) : null}
                <h2 className="text-lg font-bold">{post.title}</h2>
                <p className="mt-2 flex-1 text-sm leading-6 text-[#6f7291]">{post.excerpt}</p>
                <div className="mt-4 flex items-center justify-between gap-3 text-xs text-[#8b8fa8]">
                  <span>{post.author_name}</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={13} />
                    {new Date(post.created_at).toLocaleDateString("en-IN")}
                  </span>
                </div>
                <button
                  onClick={() => setSelectedPost(post)}
                  className="mt-4 rounded-full border border-[#6c5ce7]/20 px-4 py-2 text-sm font-semibold text-[#6c5ce7]"
                >
                  Read more
                </button>
              </article>
            ))}
          </div>
        )}
      </main>

      {selectedPost ? (
        <div className="fixed inset-0 z-50 bg-black/50 p-4" onClick={() => setSelectedPost(null)}>
          <div
            className="mx-auto mt-12 max-h-[82dvh] max-w-2xl overflow-y-auto rounded-lg bg-white p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              onClick={() => setSelectedPost(null)}
              className="float-right rounded-full p-2 hover:bg-[#f5f6fa]"
              aria-label="Close"
            >
              <X size={18} />
            </button>
            <h2 className="text-2xl font-bold">{selectedPost.title}</h2>
            <p className="mt-2 text-sm text-[#8b8fa8]">{selectedPost.author_name}</p>
            <div className="mt-5 space-y-4 text-sm leading-7 text-[#3d4054]">
              {String(selectedPost.body || "").split(/\n{2,}/).map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
