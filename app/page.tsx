"use client";
import { useEffect, useRef, useState } from "react";
import Scene from "./Scene";

const PROJECTS = [
  { n:"Cognexa", k:"AI systems", t:"AUTOMATION + CUSTOM BUILDS", d:"Their own AI company: the automation and custom builds behind the AI-search work in every engagement.", tags:["automation","ai-search","custom-ai"], hue:174 },
  { n:"Tiny Homes SA", k:"Online quotes", t:"CONFIGURATOR + PAID SEARCH", d:"Prefab homes specced, priced and enquired for without a showroom visit.", tags:["lead-gen","e-commerce","paid-ads"], hue:28 },
  { n:"Otaku Kulture", k:"Online orders", t:"STORE + SOCIAL DEMAND", d:"Anime and car-culture merch sold to a fandom that scrolls first and checks out fast.", tags:["e-commerce","paid-ads","seo"], hue:318 },
  { n:"Cajee Botes", k:"WhatsApp bookings", t:"LOCAL SEO + BOOKING", d:"Orthotics, prosthetics and compression care: assessments booked on WhatsApp, found locally.", tags:["healthcare","local-seo","booking"], hue:190 },
  { n:"Vital Socks", k:"Online store", t:"CUSTOM SHOPIFY + SEO", d:"Compression socks for nurses, runners and long office days, sized by a fit finder.", tags:["e-commerce","web-design","seo"], hue:150 },
  { n:"Austek Engineering", k:"Quote requests", t:"INDUSTRIAL SITE + LOCAL SEO", d:"Coded welding and stainless fabrication, every service set out, quote one click away.", tags:["industrial","web-design","local-seo"], hue:210 },
  { n:"Peak Leads", k:"Booked calls", t:"3D SITE + SEO", d:"Lead generation for South African trades: a scroll-driven 3D site and a call booking flow.", tags:["lead-gen","web-design","seo"], hue:200 },
];
const SHOT:Record<string,{bg:string;fg:string;ac:string;h:string;sub:string}> = {
 "Cognexa":{bg:"#07131f",fg:"#F2F5F7",ac:"#2EE6FF",h:"AI systems that answer first.",sub:"Automation + custom AI builds"},
 "Tiny Homes SA":{bg:"#f4ede1",fg:"#221a12",ac:"#c96f2e",h:"Your tiny home, priced online.",sub:"Configure · price · enquire"},
 "Otaku Kulture":{bg:"#160a24",fg:"#fff",ac:"#ff4fa3",h:"Merch for the fandom.",sub:"Anime + car culture, shipped fast"},
 "Cajee Botes":{bg:"#eef6f7",fg:"#0d2b33",ac:"#0e7c8c",h:"Care that keeps you moving.",sub:"Book an assessment on WhatsApp"},
 "Vital Socks":{bg:"#0d2b1f",fg:"#f2fbf5",ac:"#3ddc84",h:"Compression that fits your shift.",sub:"Fit finder · sized in seconds"},
 "Austek Engineering":{bg:"#14181d",fg:"#eef2f5",ac:"#f59e0b",h:"Coded welding. Stainless fabrication.",sub:"Request a quote"},
 "Peak Leads":{bg:"#0a1428",fg:"#fff",ac:"#2EE6FF",h:"Booked calls for SA trades.",sub:"3D site + search"},
};
const STAGES = ["DEMAND","PROOF","POSITION ZERO","CALCULATOR","METHOD","SERVICES"];
const fmt = (v:number)=> "R" + Math.round(v).toLocaleString("en-ZA");

export default function Page(){
  const [active,setActive]=useState(0);
  const [prog,setProg]=useState(0);
  const [stage,setStage]=useState(0);
  const [calc,setCalc]=useState({value:2500,leads:30,close:15});
  const [menu,setMenu]=useState(false);
  const galleryRef=useRef<HTMLElement>(null);

  useEffect(()=>{
    let raf=0, lenis:any=null, ctx:any=null;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if(!reduced){
      Promise.all([import("lenis"), import("gsap"), import("gsap/ScrollTrigger")]).then(([L,G,ST])=>{
        const gsap=G.default; gsap.registerPlugin(ST.ScrollTrigger);
        lenis=new L.default({ lerp:.085, wheelMultiplier:1, smoothWheel:true });
        (window as any).__lenis=lenis;
        lenis.on("scroll",(e:any)=>{ (window as any).__lenisVelocity=Math.max(-30,Math.min(30,e.velocity||0)); ST.ScrollTrigger.update(); });
        const tick=(t:number)=>lenis.raf(t*1000);
        gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0);
        ctx=gsap.context(()=>{
          // pinned-feel hero timeline: copy/news/cue scrub out as wordmark dissolves
          gsap.timeline({scrollTrigger:{trigger:".hero",start:"top top",end:"+=90%",scrub:.6}})
            .to(".hero-bl",{y:-70,opacity:0,ease:"none"},0)
            .to(".news",{y:-40,opacity:0,ease:"none"},0)
            .to(".scroll-cue",{opacity:0,ease:"none"},0);
          gsap.timeline({scrollTrigger:{trigger:"#demand",start:"top bottom",end:"center center",scrub:.6}})
            .fromTo("#demand h2",{y:90,opacity:.15},{y:0,opacity:1,ease:"none"});
          gsap.utils.toArray<HTMLElement>(".light, .services, .founders").forEach(el=>{
            gsap.fromTo(el,{clipPath:"inset(6% 0 0 0)"},{clipPath:"inset(0% 0 0 0)",ease:"none",
              scrollTrigger:{trigger:el,start:"top bottom",end:"top 35%",scrub:.5}});
          });
        });
        (window as any).__gsapCleanup=()=>{ gsap.ticker.remove(tick); ctx?.revert(); lenis.destroy(); };
      }).catch(()=>{});
    }
    const onScroll=()=>{
      cancelAnimationFrame(raf);
      raf=requestAnimationFrame(()=>{
        const vh=innerHeight, y=scrollY;
        document.documentElement.style.setProperty("--px", String(Math.min(1, y/(vh*4.6))));
        const g=galleryRef.current;
        if(g){
          const r=g.getBoundingClientRect();
          const p=Math.min(1,Math.max(0,-r.top/(r.height-vh)));
          setProg(p*(PROJECTS.length-1)); setActive(Math.round(p*(PROJECTS.length-1)));
        }
        // stage rail: which pinned chapter owns the viewport centre
        const ids=["demand","work","position-zero","calculator","method","services"];
        let cur=0;
        ids.forEach((id,i)=>{ const el=document.getElementById(id); if(el && el.getBoundingClientRect().top < vh*0.55) cur=i; });
        setStage(cur);
      });
    };
    onScroll(); addEventListener("scroll",onScroll,{passive:true});
    const io=new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target);} }),{threshold:0.12});
    document.querySelectorAll(".reveal").forEach(el=>io.observe(el));
    return ()=>{ removeEventListener("scroll",onScroll); cancelAnimationFrame(raf); io.disconnect(); (window as any).__gsapCleanup?.(); };
  },[]);

  const monthly = calc.value*calc.leads*(calc.close/100);
  const proj = PROJECTS[active];

  return <main>
    <div className="blueprint" aria-hidden="true">
      <span style={{left:"8%",top:"22%"}}>+</span><span style={{left:"88%",top:"18%"}}>+</span>
      <span style={{left:"16%",top:"72%"}}>+</span><span style={{left:"76%",top:"80%"}}>+</span>
      <span style={{left:"50%",top:"12%"}}>+</span><span style={{left:"34%",top:"88%"}}>+</span>
    </div>

    <header className="nav">
      <a className="logo" href="#top" aria-label="Position Xero home">
        <span className="logo-x">X</span>
        <span className="logo-words">POSITION<br/>XERO</span>
      </a>
      <nav className={menu?"open":""}>
        <a href="#contact">PACKAGES</a><a href="#blog">BLOG</a><a href="#work">WORK</a>
        <a href="#founders">ABOUT</a><a href="#cognexa">COGNEXA</a>
      </nav>
      <a className="wa" href="#contact">WhatsApp us</a>
      <button className="burger" aria-label="Menu" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?"✕":"☰"}</button>
    </header>

    <aside className="stage-rail" aria-hidden="true">
      <div className="rail-track"><i style={{width:`${(stage/(STAGES.length-1))*100}%`}}/></div>
      <div className="rail-labels">{STAGES.map((s,i)=><span key={s} className={i===stage?"on":""}>{s}{i<STAGES.length-1 && <i>—</i>}</span>)}</div>
    </aside>

    <div className="stage"><Scene/><div className="stage-vignette"/></div>

    {/* HERO */}
    <section className="hero" id="top">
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

    {/* DEMAND */}
    <section className="demand" id="demand">
      <div className="halftone-x" aria-hidden="true">X</div>
      <p className="eyebrow reveal">DEMAND</p>
      <h2 className="reveal">You&rsquo;re losing the click<br/>before the <span>call.</span></h2>
      <p className="dim reveal">Right now, someone within 16 km of you is searching for exactly what you do.
        They&rsquo;ll call whoever looks like the answer. Today that&rsquo;s an ad, a map pin, and increasingly
        a sentence an AI wrote about your competitor.</p>
    </section>

    {/* PROOF — curved carousel in a violet wireframe dome */}
    <section className="gallery" id="work" ref={galleryRef}>
      <div className="gallery-sticky">
        <svg className="dome" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {[330,290,250,210,170,130,90].map(r=><ellipse key={r} cx="620" cy="360" rx={r*1.45} ry={r} />)}
          {[0,30,60,90,120,150].map(a=><ellipse key={a} cx="620" cy="360" rx="480" ry="330" transform={`rotate(${a} 620 360) scale(1 .32)`} />)}
          <line x1="140" y1="360" x2="1100" y2="360"/><line x1="620" y1="20" x2="620" y2="700"/>
        </svg>
        <div className="gallery-head">
          <p className="eyebrow">PROOF — SPECIALISTS IN WEB DESIGN AND SEO</p>
          <h2>Websites that bring in enquiries.</h2>
        </div>
        <div className="arc">
          {PROJECTS.map((p,i)=>{
            const off=i-prog;
            return <article key={p.n} className={"card"+(off===0?" on":"")} aria-hidden={Math.abs(off)>.5}
              style={{ transform:`translateX(calc(-50% + ${off*58}vw)) translateY(${Math.abs(off)*34}px) rotateY(${off*-24}deg) rotate(${off*2.5}deg) scale(${1-Math.abs(off)*0.13})`,
                       opacity: Math.abs(off)>2?0:1-Math.abs(off)*0.38, zIndex:10-Math.abs(off) }}>
              <div className="browser"><i/><i/><i/><span>{p.n.toLowerCase().replace(/[^a-z]+/g,"")}.co.za</span></div>
              {(()=>{const sh=SHOT[p.n];return <div className="card-art" style={{background:sh.bg,color:sh.fg}}>
                <div className="shot-top"><b>{p.n}</b><span>Home&nbsp;&nbsp;Work&nbsp;&nbsp;About&nbsp;&nbsp;Contact</span><em style={{background:sh.ac}}>Enquire</em></div>
                <div className="shot-cols"><div>
                  <small style={{color:sh.ac}}>{p.t}</small>
                  <span className="shot-hero">{sh.h}</span>
                  <span className="shot-sub">{sh.sub}</span>
                  <span className="shot-cta" style={{background:sh.ac}}/>
                </div>
                <div className="shot-img" style={{background:`radial-gradient(110% 130% at 20% 10%, ${sh.ac}cc, transparent 58%),linear-gradient(155deg, ${sh.ac}55, #00000088)`}}>
                  <b>{p.n.split(" ").map(w=>w[0]).join("")}</b><em>★★★★★</em><i/><i/><i/></div></div>
                <div className="shot-foot">{["Enquiries tracked","Found on Google + AI","Live in 7 days"].map(x=><span key={x}>{x}</span>)}</div>
              </div>;})()}
            </article>;
          })}
        </div>
        <div className="gallery-meta">
          <div className="orange-rule"/>
          <p className="meta-k">{proj.t}</p>
          <h3>{proj.n}</h3>
          <p className="dim">{proj.d}</p>
          <ul className="tags">{proj.tags.map(t=><li key={t}>{t}</li>)}</ul>
        </div>
        <div className="gallery-foot">
          <div className="dots">{PROJECTS.map((p,i)=><i key={p.n} className={i===active?"on":""}/>)}</div>
          <div className="counter">{String(active+1).padStart(2,"0")} / {String(PROJECTS.length).padStart(2,"0")}</div>
        </div>
      </div>
    </section>

    {/* POSITION ZERO — light inversion */}
    <section className="light position-zero" id="position-zero">
      <p className="eyebrow reveal">POSITION ZERO</p>
      <p className="big reveal">Position zero is the <span>answer above the answers</span>: the snippet
        Google reads out, the source ChatGPT names.</p>
      <div className="principles">
        {[["03","Every enquiry is tracked."],["02","Reports show cost per lead."],["01","We judge the work by enquiries."]]
          .map(([n,t])=><div className="principle reveal" key={n}><span>{n}</span><p>{t}</p></div>)}
      </div>
      <p className="big reveal">That&rsquo;s where we put <span>service businesses.</span></p>
    </section>

    {/* CALCULATOR — light, sparse, underlined inputs */}
    <section className="light calc" id="calculator">
      <p className="eyebrow reveal">CALCULATOR — FREE TOOL</p>
      <h2 className="reveal">What is a missed<br/>enquiry costing you?</h2>
      <div className="calc-grid reveal">
        <div className="sliders">
          {([
            ["value","Average job value",250,20000,250,fmt(calc.value),"R250","R20,000+"],
            ["leads","Monthly enquiries",5,100,1,String(calc.leads),"5","100"],
            ["close","Close rate",1,50,1,calc.close+"%","1%","50%"],
          ] as const).map(([key,label,min,max,step,val,lo,hi])=>(
            <label key={key}><span>{label}<output>{val}</output></span>
              <input type="range" min={min} max={max} step={step} value={calc[key]}
                onChange={e=>setCalc({...calc,[key]:Number(e.target.value)})}/>
              <small><span>{lo}</span><span>{hi}</span></small>
            </label>))}
        </div>
        <div className="calc-out">
          <strong>{fmt(monthly*12)}<small> /year</small></strong>
          <p>in revenue at the numbers you entered</p>
          <p className="calc-sub"><b>{fmt(monthly)}</b>/mo · <b>{(calc.leads*calc.close/100).toFixed(1)}</b> new customers/mo</p>
          <p className="fine">Arithmetic on your three numbers (value × leads × close rate), not a projection of what we would deliver.</p>
          <a className="btn ghost-dark" href="#contact">Talk through your numbers →</a>
        </div>
      </div>
    </section>

    {/* METHOD — light, left 60% */}
    <section className="light method" id="method">
      <p className="eyebrow reveal">METHOD</p>
      <h2 className="reveal">The first 90 days</h2>
      <div className="method-rows">
        {[["01","AUDIT","We pull your search visibility, your ad accounts and the places your enquiries leak. You keep the findings whether you hire us or not."],
          ["02","BUILD","Tracking, landing pages and campaigns live by week four. You approve every rand before it spends."],
          ["03","COMPOUND","Search and AI visibility build behind the site and keep adding up. Ads can bring leads in sooner while they do."]]
          .map(([n,t,d])=><article className="reveal" key={n}><span>{n}</span><div><h3>{t}</h3><p>{d}</p></div></article>)}
      </div>
      <p className="shout small reveal">Written down before you sign. No twelve-month lock-in.</p>
    </section>

    {/* SERVICES — dark, ghost word, tilted plane */}
    <section className="services" id="services">
      <div className="ghost" aria-hidden="true">HAND-BUILT</div>
      <div className="tilt-plane" aria-hidden="true">
        <div className="browser"><i/><i/><i/><span>yourbusiness.co.za</span></div>
        <div className="tilt-art"><span>Built in code.</span><i/><i/><i/></div>
      </div>
      <p className="eyebrow reveal">SERVICES</p>
      <article className="reveal"><h2>Websites built for leads</h2>
        <p>Designed and built in code: quick to load, clear in the first screen, every call and form fill tracked.
           No WordPress, no plugin stack to keep patched.</p><p className="tag">The page every lead lands on, and you own it.</p></article>
      <article className="reveal"><h2>Search &amp; AI visibility</h2>
        <p>For Google results, AI Overviews and the answers ChatGPT and Perplexity give — technical, on-page and
           content SEO plus AI-answer optimisation.</p><p className="tag">Position zero on Google. Named source in AI answers.</p></article>
      <article className="reveal" id="cognexa"><h2>Where our AI search work comes from</h2>
        <p>We build AI systems for a living at Cognexa, our second company — so AI-search optimisation ships with
           every engagement instead of appearing as a line item.</p>
        <ul className="chips"><li>AUTOMATION</li><li>AI SEARCH OPTIMISATION</li><li>CUSTOM AI BUILDS</li></ul></article>
    </section>

    {/* AFTER THE PINNED SEQUENCE */}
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
      <div className="hero-row"><a className="wa big-wa" href="#top">WhatsApp us</a>
        <span className="dim">Or call +27 66 241 2155</span></div>
      <div className="wordmark" aria-hidden="true">POSITION XERO</div>
      <p className="fine">Hiring-test recreation by Isaac Ayomide Okunlola — original code, placeholder visuals, noindex. Not affiliated with Position Xero.</p>
    </footer>
  </main>;
}
