"use client";

import { useEffect, useRef } from "react";
import { attachTimelineMotion } from "./motion.mjs";
import { Varela_Round } from "next/font/google";
import { kogama, orewa } from "@/app/fonts";
import styles from "./Timeline.module.css";

const varela = Varela_Round({ weight: "400", subsets: ["latin"] });

const milestones = [
  { title: "Registration", date: "2026-12-15", detail: "Portal opens", art: styles.gate },
  { title: "Shortlist", date: "2027-02-20", detail: "Teams selected", art: styles.fan },
  { title: "Hackathon", date: "2027-03-05", detail: "48 hours of coding", art: styles.code },
  { title: "Finale", date: "2027-03-07", detail: "Prize ceremony", art: styles.trophy },
];

const formatDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

export default function Timeline() {
  const section = useRef(null);

  useEffect(() => {
    return attachTimelineMotion(section.current);
  }, []);

  return (
    <section ref={section} id="timeline" aria-labelledby="timeline-title" className={styles.timeline}>
      <div className={styles.stage}>
        <span className={styles.flick} aria-hidden="true" />
        <div className={styles.content}>
          <div data-timeline-motion>
            <div className={styles.motion}>
              <h1 id="timeline-title" className={orewa.className}>Timeline</h1>
            </div>
          </div>
          <ol className={styles.cards}>
            {milestones.map(({ title, date, detail, art }) => (
              <li key={title} className={styles.cardSlot} data-timeline-card>
                <div className={styles.throwCard}>
                  <div className={styles.cardBack} aria-hidden="true" />
                  <div className={styles.card}>
                    <div className={`${styles.art} ${art}`} aria-hidden="true" />
                    <time className={varela.className} dateTime={date}>
                      {formatDate.format(new Date(date))}
                    </time>
                    <h2 className={kogama.className}>{title}</h2>
                    <h3 className={varela.className}>{detail}</h3>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
