# LUP Website Content – Editorial Review

Sources provided by the project:
- `BUKU LUP.pdf` (Company Profile 2026, 29 pages)
- `Program Lembur Udjo 1.pdf` (25 pages)

## Implemented in the website branch
- `/tentang`: overview, Angklung Journey, vision/mission, facilities and positioning.
- `/program`: 9 proposed experiences: Nyaba Lembur, Workshop Angklung, SORA, Workshop Gastronomi, Botram, Art & Craft, Ingon-Ingon, Cross-Over Cultural Hub and Kaulinan Barudak Lembur.
- Header/footer navigation links to both pages; refreshed homepage experience cards.
- Updated visit and FAQ copy to avoid unapproved show times and launch claims.

## Document source map
- Company story: BUKU LUP pp. 3, 5, 8
- Vision/mission: BUKU LUP p. 7
- Siteplan and buildings: BUKU LUP pp. 6, 9–14, 20
- Workshops, gastronomy and livestock: BUKU LUP pp. 17–19
- Children activities: BUKU LUP pp. 23–29
- Nyaba Lembur: Program pp. 6–7
- Workshops: Program pp. 8, 10–11
- SORA: Program pp. 16–17
- Cultural hub: Program p. 13
- Positioning: Program pp. 18, 20–21

## Items requiring owner/editorial approval
1. **Opening date:** Program deck says September 2027 (pp. 3–4, 22). This is a planning date; no final public opening date is published in the new pages. Confirm before public release.
2. **Prices, quotas, schedules and ticket product mapping:** Neither PDF is the approved live ticket catalog. Do not turn target visitor numbers, 500-seat design capacity or proposed programs into purchasable inventory automatically.
3. **Land-area references and exact facility naming:** Program p.4 lists ±5 ha; siteplan uses a mix of spellings. Confirm with the team before publishing definitive figures.
4. **Cultural-historical claims and legal relations:** The program deck contains relationship statements about SAU/LUP and a UNESCO timeline. The new pages avoid unverified legal/legal-entity assertions and precise UNESCO dates; review source and final corporate wording before publication.
5. **Photo provenance:** Existing website assets are reused. Review each image for rights, whether it is real photography vs architectural visualization, and correspondence to its program card before release.
6. **Program status:** Source PDFs are planning / company-profile materials. Public pages explicitly describe experiences as proposed, not available to book.

## Safety
- No tickets, schedule, price, payment, database, booking API or production deployment was changed by this content update.
- Do not merge this branch into the portal ticketing branch without confirming website-host routing and content ownership.
- Run locally: `npx tsc --noEmit`, scoped ESLint, and visual review at 1440 / 768 / 390px. Tests have not been executed by this GitHub connector workflow.
