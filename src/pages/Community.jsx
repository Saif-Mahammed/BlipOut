import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Calendar, Gift, Heart, Mail, MessageSquareText, Phone, Tag, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { getCommunityPosts, getPublicConfig, likeCommunityPost } from "@/lib/api";
import { ROUTES } from "@/lib/app-config";
import { BlipOutWordmark } from "@/components/brand/BlipOutWordmark";
import { Skeleton } from "@/components/ui/skeleton";

const launchOffer = {
  starts: "15/05/2026",
  ends: "15/06/2026",
  endsAt: Date.UTC(2026, 5, 15, 18, 29, 59, 999),
  storePrice: "₹499/month",
  vendorPrice: "₹99/month",
};

function isFreeMonthOfferActive(platformConfig = {}) {
  return (
    Date.now() <= launchOffer.endsAt &&
    platformConfig.free_month_is_back_enabled === true
  );
}

const officialCards = [
  {
    title: "First working month free",
    copy: `Stores and street vendors can activate from ${launchOffer.starts} to ${launchOffer.ends} with the first working month free. Customer accounts remain free.`,
    offerOnly: true,
  },
  {
    title: "Subscriptions after the offer",
    copy: `Store plans continue from ${launchOffer.storePrice}; street vendor broadcasting continues from ${launchOffer.vendorPrice}. Final charges are always shown before activation or renewal.`,
  },
  {
    title: "Official support",
    copy: "Need launch help, onboarding support, or account guidance? Contact BlipOut directly by phone or email.",
  },
];

export default function Community() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState([]);
  const [selectedTag, setSelectedTag] = useState("");
  const [selectedPost, setSelectedPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [platformConfig, setPlatformConfig] = useState({});
  const [likesMap, setLikesMap] = useState({});

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getCommunityPosts({ tag: selectedTag || undefined })
      .then((response) => {
        if (alive) {
          const fetched = Array.isArray(response?.data) ? response.data : response?.data?.data || [];
          setPosts(fetched);
          setLikesMap((prev) => {
            const next = { ...prev };
            for (const post of fetched) {
              if (!next[post.id]) next[post.id] = { liked: false, count: post.like_count ?? 0 };
            }
            return next;
          });
        }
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

  useEffect(() => {
    let alive = true;
    getPublicConfig()
      .then((response) => {
        if (alive) setPlatformConfig(response?.data?.platformConfig || {});
      })
      .catch(() => {
        if (alive) setPlatformConfig({});
      });
    return () => {
      alive = false;
    };
  }, []);

  const tags = useMemo(
    () => Array.from(new Set(posts.flatMap((post) => post.tags || []))).slice(0, 12),
    [posts],
  );
  const freeMonthOfferActive = isFreeMonthOfferActive(platformConfig);

  const handleTagChange = (tag) => {
    setSelectedTag(tag);
    document.getElementById("community-posts-anchor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleLike = async (postId) => {
    if (likesMap[postId]?.liked) return;
    setLikesMap((prev) => ({ ...prev, [postId]: { liked: true, count: (prev[postId]?.count ?? 0) + 1 } }));
    try {
      const res = await likeCommunityPost(postId);
      setLikesMap((prev) => ({ ...prev, [postId]: { liked: true, count: res?.data?.like_count ?? prev[postId]?.count } }));
    } catch {
      setLikesMap((prev) => ({ ...prev, [postId]: { liked: false, count: Math.max(0, (prev[postId]?.count ?? 1) - 1) } }));
    }
  };

  return (
    <div className="min-h-screen bg-[#f2f3ff] text-[#131b2e]">
      <header className="sticky top-0 z-20 border-b border-[#131b2e]/8 bg-white/90 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#131b2e]/10 bg-white"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <BlipOutWordmark className="scale-90" />
          <button
            onClick={() => navigate("/user-dashboard")}
            className="rounded-full bg-[#4f46e5] px-4 py-2 text-sm font-semibold text-white"
          >
            Shop
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 grid gap-5 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#4f46e5]">
              Community
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-5xl">Official BlipOut updates</h1>
            <p className="mt-3 max-w-2xl text-sm font-semibold leading-6 text-[#464555]">
              Product announcements, launch offer details, store guidance, rider notes, and support information from the BlipOut team.
            </p>
          </div>
          {freeMonthOfferActive ? (
            <div className="rounded-[28px] border border-[#4f46e5]/18 bg-white p-5 shadow-[0_18px_48px_rgba(30,22,51,0.08)]">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-[#e2e7ff] text-[#4f46e5]">
                  <Gift size={22} />
                </span>
                <div>
                  <p className="text-sm font-black text-[#131b2e]">Launch offer</p>
                  <p className="text-xs font-semibold text-[#464555]">{launchOffer.starts} to {launchOffer.ends}</p>
                </div>
              </div>
              <p className="mt-4 text-sm font-semibold leading-6 text-[#464555]">
                    Launch offer live: first working month free for store owners and street vendors. Customers use BlipOut free.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs font-black">
                <Link to={ROUTES.SIGNUP} className="rounded-2xl bg-[#4f46e5] px-4 py-3 text-center text-white">Activate</Link>
                <a href="tel:7989228853" className="rounded-2xl border border-[#131b2e]/10 bg-white px-4 py-3 text-center text-[#131b2e]">Call</a>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mb-8 grid gap-3 md:grid-cols-3">
          {officialCards.filter((card) => !card.offerOnly || freeMonthOfferActive).map((card) => (
            <article key={card.title} className="rounded-[24px] border border-[#131b2e]/8 bg-white p-5 shadow-sm">
              <h2 className="text-base font-black text-[#131b2e]">{card.title}</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#464555]">{card.copy}</p>
            </article>
          ))}
        </div>

        <div className="mb-8 flex flex-col gap-4 rounded-[24px] border border-[#131b2e]/8 bg-[#131b2e] p-5 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-black">Contact BlipOut</p>
            <p className="mt-1 text-sm font-semibold text-white/70">For onboarding, subscriptions, support, and launch questions.</p>
          </div>
          <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
            <a
              href="tel:7989228853"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/18 bg-[#283044] px-5 text-sm font-black leading-none !text-white shadow-sm transition hover:bg-[#333b52] focus:outline-none focus:ring-2 focus:ring-white sm:min-w-[11rem]"
              aria-label="Call BlipOut at 7989228853"
            >
              <Phone size={16} className="shrink-0 text-white" aria-hidden="true" />
              <span className="text-white">Call 7989228853</span>
            </a>
            <a
              href="mailto:contact@blipout.com"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#4f46e5] px-5 text-sm font-black leading-none text-white shadow-sm ring-1 ring-white/10 transition hover:bg-[#4338ca] focus:outline-none focus:ring-2 focus:ring-white sm:min-w-[15rem]"
              aria-label="Email BlipOut at contact@blipout.com"
            >
              <Mail size={16} className="shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-all sm:break-normal">contact@blipout.com</span>
            </a>
          </div>
        </div>

        <div id="community-posts-anchor" className="mb-6 flex flex-wrap gap-2 scroll-mt-20">
          <button
            onClick={() => handleTagChange("")}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${!selectedTag ? "bg-[#131b2e] text-white" : "bg-white text-[#464555] hover:bg-[#e2e7ff]"}`}
          >
            All
          </button>
          {tags.map((tag) => (
            <button
              key={tag}
              onClick={() => handleTagChange(tag)}
              className={`inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${selectedTag === tag ? "bg-[#4f46e5] text-white" : "bg-white text-[#464555] hover:bg-[#e2e7ff]"}`}
            >
              <Tag size={13} />
              {tag}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-64 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          posts.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
              <article
                key={post.id}
                className="flex min-h-[250px] flex-col rounded-lg border border-[#131b2e]/8 bg-white p-5 shadow-sm"
              >
                {post.image_url ? (
                  <img
                    src={post.image_url}
                    alt={post.title}
                    className="mb-4 aspect-[16/9] rounded-md object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : null}
                <h2 className="text-lg font-bold">{post.title}</h2>
                <p className="mt-2 flex-1 text-sm leading-6 text-[#464555]">{post.excerpt}</p>
                <div className="mt-4 flex items-center justify-between gap-3 text-xs text-[#8b8fa8]">
                  <span>{post.author_name}</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={13} />
                    {new Date(post.created_at).toLocaleDateString("en-IN")}
                  </span>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    onClick={() => setSelectedPost(post)}
                    className="flex-1 rounded-full border border-[#4f46e5]/20 px-4 py-2 text-sm font-semibold text-[#4f46e5]"
                  >
                    Read more
                  </button>
                  <button
                    onClick={() => handleLike(post.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition-colors ${likesMap[post.id]?.liked ? "bg-[#ffe4e6] text-[#e11d48]" : "border border-[#131b2e]/10 bg-white text-[#464555] hover:bg-[#ffe4e6] hover:text-[#e11d48]"}`}
                    aria-label="Like this post"
                  >
                    <Heart size={14} className={likesMap[post.id]?.liked ? "fill-current" : ""} />
                    {likesMap[post.id]?.count > 0 ? <span>{likesMap[post.id].count}</span> : null}
                  </button>
                </div>
              </article>
              ))}
            </div>
          ) : (
            <div className="rounded-[28px] border border-dashed border-[#d8dcf0] bg-white px-6 py-12 text-center">
              <MessageSquareText className="mx-auto size-10 text-[#4f46e5]" />
              <h2 className="mt-4 text-xl font-semibold text-[#131b2e]">
                {selectedTag ? `No posts tagged "${selectedTag}" yet` : "Official posts are coming soon"}
              </h2>
              <p className="mt-2 text-sm text-[#464555]">
                {selectedTag
                  ? "Try selecting a different tag, or view all posts."
                  : "BlipOut community posts are published by the admin team. Check back here for launch notes, seller guidance, and product updates."}
              </p>
              {selectedTag ? (
                <button
                  onClick={() => handleTagChange("")}
                  className="mt-4 rounded-full bg-[#4f46e5] px-5 py-2 text-sm font-semibold text-white"
                >
                  View all posts
                </button>
              ) : (
                <Link
                  to={ROUTES.SIGNUP}
                  className="mt-4 inline-block rounded-full bg-[#4f46e5] px-5 py-2 text-sm font-semibold text-white"
                >
                  Create an account
                </Link>
              )}
            </div>
          )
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
              className="float-right rounded-full p-2 hover:bg-[#faf8ff]"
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
