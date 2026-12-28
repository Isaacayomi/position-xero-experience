"use client";
import { useEffect, useRef, useState } from "react";
import Scene from "./Scene";

/* v5 — one pinned sequence. The section is ~1100vh tall; a sticky 100svh
   viewport holds the WebGL Scene (sibling component, owns all visuals incl.
   the light background and the proof gallery) with DOM overlays crossfading
   / sliding by scroll-progress segment. Progress p (0..1 across the pinned
   section) is published as window.__stageP and the --px CSS var for Scene;
   Lenis velocity is published clamped to ±30 as window.__lenisVelocity. */

const PROJECTS = [
  { n:"Cognexa", t:"AUTOMATION + CUSTOM BUILDS", d:"Their own AI company: the automation and custom builds behind the AI-search work in every engagement.", tags:["automation","ai-search","custom-ai"] },
  { n:"Tiny Homes SA", t:"CONFIGURATOR + PAID SEARCH", d:"Prefab homes specced, priced and enquired for without a showroom visit.", tags:["lead-gen","e-commerce","paid-ads"] },
  { n:"Otaku Kulture", t:"STORE + SOCIAL DEMAND", d:"Anime and car-culture merch sold to a fandom that scrolls first and checks out fast.", tags:["e-commerce","paid-ads","seo"] },
  { n:"Cajee Botes", t:"LOCAL SEO + BOOKING", d:"Orthotics, prosthetics and compression care: assessments booked on WhatsApp, found locally.", tags:["healthcare","local-seo","booking"] },
  { n:"Vital Socks", t:"CUSTOM SHOPIFY + SEO", d:"Compression socks for nurses, runners and long office days, sized by a fit finder.", tags:["e-commerce","web-design","seo"] },
  { n:"Austek Engineering", t:"INDUSTRIAL SITE + LOCAL SEO", d:"Coded welding and stainless fabrication, every service set out, quote one click away.", tags:["industrial","web-design","local-seo"] },
  { n:"Peak Leads", t:"3D SITE + SEO", d:"Lead generation for South African trades: a scroll-driven 3D site and a call booking flow.", tags:["lead-gen","web-design","seo"] },
];
const STAGES = ["DEMAND","PROOF","POSITION ZERO","CALCULATOR","METHOD","SERVICES"];
/* segment boundaries in pinned progress p; fade = crossfade width each side */
const SEGMENTS = [
  { id:"hero",          start:0,   end:.12, fade:.022 },
  { id:"demand",        start:.12, end:.24, fade:.016 },
  { id:"work",          start:.24, end:.48, fade:.02  },
  { id:"position-zero", start:.48, end:.58, fade:.02  },
  { id:"calculator",    start:.58, end:.70, fade:.02  },
  { id:"method",        start:.70, end:.82, fade:.02  },
  { id:"services",      start:.82, end:1,   fade:.02  },
];
/* services copy waits for the dark return: fades in .86–.88, not at .82
   while the background is still pale (Scene completes the lerp by .88) */
const SERVICES_COPY_IN = .86;
const fmt = (v:number)=> "R" + Math.round(v).toLocaleString("en-ZA");
const clamp01 = (v:number)=> Math.min(1, Math.max(0, v));
const smooth = (v:number)=> v*v*(3-2*v);

export default function Page(){
  const [segment,setSegment]=useState(0);        // 0 hero … 6 services
  const [active,setActive]=useState(0);          // proof project index
  const [calc,setCalc]=useState({value:2500,leads:30,close:15});
  const [menu,setMenu]=useState(false);
  const [bgLight,setBgLight]=useState(false); // bg lerp past midpoint (.49–.85)
  const pinRef=useRef<HTMLElement>(null);
  const overlayRefs=useRef<(HTMLElement|null)[]>([]);
  const metaRef=useRef<HTMLDivElement>(null);
  const railRef=useRef<HTMLElement>(null);
  const railFillRef=useRef<HTMLElement>(null);
  const lenisRef=useRef<any>(null);
  const reducedRef=useRef(false);
  const segRef=useRef(0), projRef=useRef(0), bgLightRef=useRef(false);

  useEffect(()=>{
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    reducedRef.current = reduced;
    let raf=0, queued=false, cancelled=false;
    let lenis:any=null, tick:((t:number)=>void)|null=null, gsapRef:any=null;
    (window as any).__lenisVelocity = 0;

    const update=()=>{
      queued=false;
      const pin=pinRef.current; if(!pin) return;
      const vh=innerHeight, rect=pin.getBoundingClientRect();
      const total=Math.max(1, pin.offsetHeight - vh);
      const p=clamp01(-rect.top/total);
      (window as any).__stageP=p;
      document.documentElement.style.setProperty("--px", String(p));

      /* which segment owns p */
      let seg=SEGMENTS.length-1;
      for(let i=0;i<SEGMENTS.length;i++){ if(p < SEGMENTS[i].end){ seg=i; break; } }
      if(seg!==segRef.current){ segRef.current=seg; setSegment(seg); }
      const bl = p>=.49 && p<.85;
      if(bl!==bgLightRef.current){ bgLightRef.current=bl; setBgLight(bl); }

      /* overlay crossfade/slide, written straight to the DOM (no re-render) */
      SEGMENTS.forEach((s,i)=>{
        const el=overlayRefs.current[i]; if(!el) return;
        let o:number, y=0;
        if(reduced){
          o = (p>=s.start && (p<s.end || s.end===1)) ? 1 : 0;
        }else{
          const enter = s.start===0 ? 1
            : s.id==="services" ? clamp01((p-SERVICES_COPY_IN)/s.fade)
            : clamp01((p-s.start)/s.fade);
          const exit  = s.end===1   ? 1 : clamp01((s.end-p)/s.fade);
          o = smooth(Math.min(enter,exit));
          y = (1-enter)*44 - (1-exit)*44;
        }
        el.style.opacity=String(o);
        el.style.transform = y ? `translate3d(0,${y.toFixed(1)}px,0)` : "";
        el.style.visibility = o<=0.001 ? "hidden" : "visible";
      });

      /* proof: cycle 7 projects by sub-progress of .24–.48 */
      const prog=clamp01((p-.24)/.24)*(PROJECTS.length-1);
      const idx=Math.round(prog);
      if(idx!==projRef.current){ projRef.current=idx; setActive(idx); }
      const meta=metaRef.current;
      if(meta){
        if(reduced){ meta.style.opacity="1"; meta.style.transform=""; }
        else{
          const d=Math.abs(prog-idx);
          meta.style.opacity=String(Math.max(.55, 1-d*.9));
          meta.style.transform=`translate3d(${((idx-prog)*26).toFixed(1)}px,0,0)`;
        }
      }

      /* stage rail fill + fade out once the pinned viewport leaves */
      if(railFillRef.current)
        railFillRef.current.style.width=`${(clamp01((p-.12)/.88)*100).toFixed(2)}%`;
      if(railRef.current){
        const vis=clamp01((rect.bottom - vh*0.35)/(vh*0.65));
        railRef.current.style.opacity=String(vis);
        railRef.current.style.visibility=vis<=0.001?"hidden":"visible";
      }
    };
    const queue=()=>{ if(!queued){ queued=true; raf=requestAnimationFrame(update); } };
    update();
    addEventListener("scroll",queue,{passive:true});
    addEventListener("resize",queue);

    /* Lenis smooth scroll driven by the GSAP ticker (skipped if reduced) */
    if(!reduced){
      Promise.all([import("lenis"), import("gsap")]).then(([L,G])=>{
        if(cancelled) return;
        const gsap=G.default; gsapRef=gsap;
        lenis=new L.default({ lerp:.085, wheelMultiplier:1, smoothWheel:true });
        lenisRef.current=lenis;
        (window as any).__lenis=lenis;
        lenis.on("scroll",(e:any)=>{
          (window as any).__lenisVelocity=Math.max(-30,Math.min(30,e.velocity||0));
          queue();
        });
        tick=(t:number)=>lenis.raf(t*1000);
        gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0);
        update();
      }).catch(()=>{ /* native scroll still drives p */ });
    }

    const io=new IntersectionObserver(es=>es.forEach(e=>{
      if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); }
    }),{threshold:0.12});
    document.querySelectorAll(".reveal").forEach(el=>io.observe(el));

    return ()=>{
      cancelled=true;
      removeEventListener("scroll",queue); removeEventListener("resize",queue);
      cancelAnimationFrame(raf); io.disconnect();
      if(tick && gsapRef) gsapRef.ticker.remove(tick);
      lenis?.destroy(); lenisRef.current=null;
      (window as any).__lenisVelocity=0;
    };
  },[]);

  /* nav targets inside the pinned sequence scroll to a progress point;
     targets after it scroll to the element. Lenis when present. */
  const goP=(p:number)=>(e:React.MouseEvent)=>{
    e.preventDefault(); setMenu(false);
    const pin=pinRef.current; if(!pin) return;
    const y=pin.offsetTop + p*Math.max(1,pin.offsetHeight-innerHeight);
    if(lenisRef.current) lenisRef.current.scrollTo(y,{duration:1.5});
    else scrollTo({top:y,behavior:reducedRef.current?"auto":"smooth"});
  };
  const goId=(id:string)=>(e:React.MouseEvent)=>{
    e.preventDefault(); setMenu(false);
    const el=document.getElementById(id); if(!el) return;
    if(lenisRef.current) lenisRef.current.scrollTo(el,{duration:1.5});
    else el.scrollIntoView({behavior:reducedRef.current?"auto":"smooth"});
  };

  const monthly = calc.value*calc.leads*(calc.close/100);
  const proj = PROJECTS[active];
  const stage = segment-1;                       // -1 during hero
  const light = bgLight;                          // pale bg .49–.85 (nav/rail ink)
  const ov=(i:number)=>({
    ref:(el:HTMLElement|null)=>{ overlayRefs.current[i]=el; },
    className:"v5-overlay"+(i===0?" v5-hero":"")+(segment===i?" is-active":""),
    "aria-hidden":segment!==i,
    inert:segment!==i,
  });

  return <main>
    <div className="blueprint" aria-hidden="true">
      <span style={{left:"8%",top:"22%"}}>+</span><span style={{left:"88%",top:"18%"}}>+</span>
      <span style={{left:"16%",top:"72%"}}>+</span><span style={{left:"76%",top:"80%"}}>+</span>
      <span style={{left:"50%",top:"12%"}}>+</span><span style={{left:"34%",top:"88%"}}>+</span>
    </div>

    <header className={"nav"+(light?" on-light":"")}>
      <a className="logo" href="#top" aria-label="Position Xero home" onClick={goP(0)}>
        <span className="logo-x">X</span>
        <span className="logo-words">POSITION<br/>XERO</span>
      </a>
      <nav className={menu?"open":""}>
        <a href="#contact" onClick={goId("contact")}>PACKAGES</a>
        <a href="#blog" onClick={goId("blog")}>BLOG</a>
        <a href="#work" onClick={goP(.36)}>WORK</a>
        <a href="#founders" onClick={goId("founders")}>ABOUT</a>
        <a href="#cognexa" onClick={goP(.91)}>COGNEXA</a>
      </nav>
      <a className="wa" href="#contact" onClick={goId("contact")}>WhatsApp us</a>
      <button className="burger" aria-label="Menu" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?"✕":"☰"}</button>
    </header>

    <aside className={"stage-rail"+(light?" on-light":"")} ref={railRef} aria-hidden="true">
      <div className="rail-track"><i ref={railFillRef}/></div>
      <div className="rail-labels">{STAGES.map((s,i)=>
        <span key={s} className={i===stage?"on":""}>{s}{i<STAGES.length-1 && <i>—</i>}</span>)}</div>
    </aside>

    {/* ===== PINNED SEQUENCE (~1100vh, sticky 100svh viewport) ===== */}
    <section className="v5-pin" id="top" ref={pinRef}>
      <div className="v5-sticky">
        <div className="v5-stage"><Scene/></div>

        {/* HERO 0–.12 */}
        <section {...ov(0)}>
          <h1 className="sr-only">Position Xero — web design and SEO for South African businesses</h1>
          <div className="hero-bl">
            <div className="orange-rule"/>
            <p className="eyebrow">SPECIALISTS IN</p>
            <h2 className="hero-head">Web design<br/><span>and SEO.</span></h2>
            <p className="lede">Websites that bring in enquiries, and search work that gets you found.</p>
          </div>
          <aside className="news">
            <h3>NEWS</h3>
            <ul>
              <li><time>2026.12.16</time>AI answers are the new page one — here is how we track them.</li>
              <li><time>2026.12.09</time>Cognexa builds ship inside every engagement.</li>
              <li><time>2026.12.08</time>Package sites live within 7 days of your details.</li>
            </ul>
          </aside>
          <p className="scroll-cue">SCROLL TO EXPLORE<span/></p>
        </section>

        {/* DEMAND .12–.24 — lower-left */}
        <section {...ov(1)} id="demand">
          <div className="v5-pad v5-demand">
            <div className="orange-rule"/>
            <p className="eyebrow">DEMAND</p>
            <h2>You&rsquo;re losing<br/>the click before<br/>the <span>call.</span></h2>
            <p className="dim">Right now, someone within 16 km of you is searching for exactly what you do.
              They&rsquo;ll call whoever looks like the answer. Today that&rsquo;s an ad, a map pin, and increasingly
              a sentence an AI wrote about your competitor.</p>
          </div>
        </section>

        {/* PROOF .24–.48 — gallery is WebGL (Scene); DOM meta bottom-left */}
        <section {...ov(2)} id="work">
          <div className="gallery-meta" ref={metaRef}>
            <div className="orange-rule"/>
            <p className="meta-k">PROOF — {proj.t}</p>
            <h3>{proj.n}</h3>
            <p className="dim">{proj.d}</p>
            <ul className="tags">{proj.tags.map(t=><li key={t}>{t}</li>)}</ul>
          </div>
          <div className="gallery-foot">
            <div className="dots">{PROJECTS.map((p,i)=><i key={p.n} className={i===active?"on":""}/>)}</div>
            <div className="counter">{String(active+1).padStart(2,"0")} / {String(PROJECTS.length).padStart(2,"0")}</div>
          </div>
        </section>

        {/* POSITION ZERO .48–.58 — light text, transparent (Scene paints bg) */}
        <section {...ov(3)} id="position-zero" className={ov(3).className+" light v5-light"}>
          <div className="v5-pad v5-pz">
            <div>
              <p className="eyebrow">POSITION ZERO</p>
              <p className="big">Position zero is the <span>answer above the answers</span>: the snippet
                Google reads out, the source ChatGPT names.</p>
              <p className="big">That&rsquo;s where we put <span>service businesses.</span></p>
            </div>
            <div className="principles">
              {[["03","Every enquiry is tracked."],["02","Reports show cost per lead."],["01","We judge the work by enquiries."]]
                .map(([n,t])=><div className="principle" key={n}><span>{n}</span><p>{t}</p></div>)}
            </div>
          </div>
        </section>

        {/* CALCULATOR .58–.70 — light, sparse, working sliders */}
        <section {...ov(4)} id="calculator" className={ov(4).className+" light v5-light calc"}>
          <div className="v5-pad">
            <p className="eyebrow">CALCULATOR — FREE TOOL</p>
            <h2>What is a missed<br/>enquiry costing you?</h2>
            <div className="calc-grid">
              <div className="sliders">
                {([
                  ["value","Average job value",250,20000,250,fmt(calc.value),"R250","R20,000+"],
                  ["leads","Monthly enquiries",5,100,1,String(calc.leads),"5","100"],
                  ["close","Close rate",1,50,1,calc.close+"%","1%","50%"],
                ] as const).map(([key,label,min,max,step,val,lo,hi])=>(
                  <label key={key}><span>{label}<output>{val}</output></span>
                    <input type="range" min={min} max={max} step={step} value={calc[key]} aria-label={label}
                      onChange={e=>setCalc({...calc,[key]:Number(e.target.value)})}/>
                    <small><span>{lo}</span><span>{hi}</span></small>
                  </label>))}
              </div>
              <div className="calc-out">
                <strong>{fmt(monthly*12)}<small> /year</small></strong>
                <p>in revenue at the numbers you entered</p>
                <p className="calc-sub"><b>{fmt(monthly)}</b>/mo · <b>{(calc.leads*calc.close/100).toFixed(1)}</b> new customers/mo</p>
                <p className="fine">Arithmetic on your three numbers (value × leads × close rate), not a projection of what we would deliver.</p>
                <a className="btn ghost-dark" href="#contact" onClick={goId("contact")}>Talk through your numbers →</a>
              </div>
            </div>
          </div>
        </section>

        {/* METHOD .70–.82 — light, 3 columns */}
        <section {...ov(5)} id="method" className={ov(5).className+" light v5-light method"}>
          <div className="v5-pad">
            <p className="eyebrow">METHOD</p>
            <h2>The first 90 days</h2>
            <div className="method-rows">
              {[["01","AUDIT","We pull your search visibility, your ad accounts and the places your enquiries leak. You keep the findings whether you hire us or not."],
                ["02","BUILD","Tracking, landing pages and campaigns live by week four. You approve every rand before it spends."],
                ["03","COMPOUND","Search and AI visibility build behind the site and keep adding up. Ads can bring leads in sooner while they do."]]
                .map(([n,t,d])=><article key={n}><span>{n}</span><div><h3>{t}</h3><p>{d}</p></div></article>)}
            </div>
            <p className="shout small">Written down before you sign. No twelve-month lock-in.</p>
          </div>
        </section>

        {/* SERVICES .82–1 — dark copy */}
        <section {...ov(6)} id="services" className={ov(6).className+" v5-services"}>
          <div className="ghost" aria-hidden="true">HAND-BUILT</div>
          <div className="v5-pad v5-services-pad">
            <p className="eyebrow">SERVICES</p>
            <div className="v5-services-grid">
              <article><h2>Websites built for leads</h2>
                <p>Designed and built in code: quick to load, clear in the first screen, every call and form fill tracked.
                   No WordPress, no plugin stack to keep patched.</p><p className="tag">The page every lead lands on, and you own it.</p></article>
              <article><h2>Search &amp; AI visibility</h2>
                <p>For Google results, AI Overviews and the answers ChatGPT and Perplexity give — technical, on-page and
                   content SEO plus AI-answer optimisation.</p><p className="tag">Position zero on Google. Named source in AI answers.</p></article>
              <article id="cognexa"><h2>Where our AI search work comes from</h2>
                <p>We build AI systems for a living at Cognexa, our second company — so AI-search optimisation ships with
                   every engagement instead of appearing as a line item.</p>
                <ul className="chips"><li>AUTOMATION</li><li>AI SEARCH OPTIMISATION</li><li>CUSTOM AI BUILDS</li></ul></article>
            </div>
          </div>
        </section>
      </div>
    </section>

    {/* ===== AFTER THE PINNED SEQUENCE ===== */}
    <section className="founders" id="founders">
      <p className="eyebrow reveal">WHO YOU&rsquo;RE WORKING WITH</p>
      <h2 className="reveal">Founder-led, with<br/>open-book reporting</h2>
      <div className="stats reveal">
        {[["100%","Open-book reporting on every rand"],["24h","To reply to every enquiry"],
          ["0","Long-term contracts required"],["7 days","To a live package site, once we have your details"]]
          .map(([v,l])=><div key={l}><strong>{v}</strong><span>{l}</span></div>)}
      </div>
      <div className="founder-grid reveal">
        <div className="portrait" role="img" aria-label="Placeholder portrait of the co-founders">
          <span className="person"><i>RB</i></span><span className="person alt"><i>KH</i></span><i>portrait placeholder — original asset not reused</i>
        </div>
        <div>
          <h3>Ronnie James Botes &amp; Keegan Shane Haumann, Co-Founders</h3>
          <p className="dim">Founder-led from Centurion: Ronnie from web builds and SEO, Keegan from full-stack
            development. You work with the person who runs your service, and a founder stays close to the account —
            every rand, every lead, every report visible.</p>
          <p className="dim"><strong>Don&rsquo;t take our word for it. Audit us.</strong> A young domain means a weak
            backlink grade today; authority compounds with age, content and real citations. We publish that anyway.</p>
          <ul className="chips"><li>Month-to-month</li><li>No lock-in contracts</li><li>Founder-led</li></ul>
        </div>
      </div>
    </section>

    <section className="problem">
      <p className="eyebrow reveal">THE PROBLEM</p><h2 className="reveal">Where the leads go missing</h2>
      <div className="trio">
        {[["“Website looks great but doesn’t convert”","A site can look beautiful, cost a lot and still bring in no leads. Pages engineered to turn visitors into booked calls."],
          ["“Invisible on Google and AI search”","If you’re not on page 1, or in ChatGPT and Perplexity answers, your competitors are."],
          ["“Running ads but not getting leads”","Clicks without conversions mean bad targeting, bad copy or a broken funnel. We fix each one."]]
          .map(([t,d])=><article className="reveal" key={t}><h3>{t}</h3><p className="dim">{d}</p></article>)}
      </div>
    </section>

    <section className="process">
      <p className="eyebrow reveal">OUR PROCESS</p><h2 className="reveal">Up and running in 3 steps</h2>
      <ol>
        {[["Say hello on WhatsApp","Tell us about your business. We point you to the package that fits — no forms or calls needed, reply within 24 hours."],
          ["Your plan, in writing","Price and timeline written down before you sign. Nothing starts until you’ve said yes."],
          ["Live, then looked after","Package sites go live within 7 days of getting your details, then we keep looking after it."]]
          .map(([t,d],i)=><li className="reveal" key={t}><span>{i+1}</span><div><h3>{t}</h3><p className="dim">{d}</p></div></li>)}
      </ol>
      <div className="industries reveal">
        {["Service businesses & trades","Healthcare practices","Online stores","Industrial & engineering"].map(x=><span key={x}>{x}</span>)}
      </div>
    </section>

    <section className="blog" id="blog">
      <p className="eyebrow reveal">BLOG</p><h2 className="reveal">Notes from position zero</h2>
      <div className="trio">
        {[["DEC 2026","AI answers are the new page one"],["NOV 2026","What a lead actually costs in SA trades"],["OCT 2026","Why we hand-build every site"]]
          .map(([d,t],i)=><article className="reveal blog-card" key={t}><div className={"blog-art a"+i}><span>X</span></div><time>{d} · POSITION ZERO NOTES</time><h3>{t}</h3><p className="dim">Read the note →</p></article>)}
      </div>
    </section>

    <footer className="cta" id="contact">
      <p className="eyebrow">CENTURION, GAUTENG · WE REPLY WITHIN 24 HOURS</p>
      <h2>Your free website,<br/><span>built in code.</span></h2>
      <p className="dim">We build it free, then from $49.90/month to host it and look after it. No contract.
        Bigger projects are priced on your brief.</p>
      <div className="hero-row"><a className="wa big-wa" href="#top" onClick={goP(0)}>WhatsApp us</a>
        <span className="dim">Or call +27 66 241 2155</span></div>
      <div className="wordmark" aria-hidden="true">POSITION XERO</div>
      <p className="fine">Hiring-test recreation by Isaac Ayomide Okunlola — original code, placeholder visuals, noindex. Not affiliated with Position Xero.</p>
    </footer>
  </main>;
}
