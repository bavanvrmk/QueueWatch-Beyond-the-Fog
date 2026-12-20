# State audit of the national highway pack

[Source and rebuild instructions](INDIA.md) · [Validation protocol](PROTOCOL.md)

Run `python tools/state-audit.py file.parquet` with the pinned 2024 MoRTH extract, DuckDB and Shapely. Compare each identifiable existing NH line against the shipped India pack after simplification, rounding and 256-edge splitting. A gap flags a label with any unmatched chunk. Counts of labels per area avoid adding lanes or carriageway lengths. Unresolved rows have no standard NH reference. They require review before adding aliases. The source combines Gujarat with other territories and also lists Daman Diu separately. Preserve this ambiguity. Zero rows means no eligible record under that area name.

This checks ingestion only. It cannot establish current designations, junction connectivity or completeness. The independent OSM pack stays separate. Never use these counts as a percentage of India's roads.

| Source area | Distinct NH labels | Labels with gaps | Unresolved rows | Bus stretches / police cities |
|---|---:|---|---:|---|
| Andaman and Nicobar Islands | 1 | — | 0 | — / — |
| Andhra Pradesh | 48 | — | 29 | NH 16 / — |
| Arunachal Pradesh | 13 | — | 31 | — / — |
| Assam | 35 | — | 34 | — / — |
| Bihar | 53 | — | 26 | — / — |
| Chandigarh | 0 | — | 0 | — / Chandigarh |
| Chhattisgarh | 19 | — | 8 | — / — |
| Daman Diu | 0 | — | 2 | — / — |
| Delhi | 7 | — | 9 | NH 44 / Delhi |
| Goa | 6 | — | 1 | — / — |
| Gujarat, Daman and Diu and Dadra and Nagar Haveli | 43 | — | 59 | — / — |
| Haryana | 34 | — | 13 | — / — |
| Himachal Pradesh | 19 | — | 1 | — / — |
| Jammu and Kashmir | 9 | — | 24 | — / — |
| Jharkhand | 30 | — | 2 | — / — |
| Karnataka | 46 | — | 25 | — / Bengaluru |
| Kerala | 11 | — | 33 | — / — |
| Ladakh | 3 | — | 0 | — / — |
| Lakshadweep | 0 | — | 0 | — / — |
| Madhya Pradesh | 45 | — | 85 | — / — |
| Maharashtra | 99 | — | 32 | — / Mumbai, Pune |
| Manipur | 11 | — | 9 | — / — |
| Meghalaya | 5 | — | 19 | — / — |
| Mizoram | 9 | — | 25 | — / — |
| Nagaland | 11 | — | 21 | — / — |
| Odisha | 31 | — | 21 | — / — |
| Puducherry | 0 | — | 0 | — / — |
| Punjab | 34 | — | 24 | — / — |
| Rajasthan | 49 | — | 40 | — / — |
| Sikkim | 8 | — | 12 | — / — |
| Tamil Nadu | 48 | — | 41 | NH 32 / Chennai |
| Telangana | 28 | — | 6 | NH 65, NH 44 / Hyderabad |
| Tripura | 5 | — | 10 | — / — |
| Uttar Pradesh | 81 | — | 51 | — / — |
| Uttarakhand | 24 | — | 9 | — / — |
| West Bengal | 35 | — | 35 | — / — |

Bus data covers selected stretches only. City reports have no guaranteed highway or direction match. See [source age limits](DATA.md) and [measured availability](INDIA.md). Both use [Reclaim](https://api.reclaim.city/docs/) without a key. Public access alone does not establish redistribution rights. Keep raw feeds out of releases. Amazon Location uses an optional restricted key per request and its estimates expire after one minute. No continuous national car feed is available here.

Before updating a label, match a current notification to termini, direction and geometry. Review breaks, service roads and forks with a passenger. Do not infer a new alignment from a shared number or fill missing observations with synthetic traffic.
