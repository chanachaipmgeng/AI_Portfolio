import asyncio
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy import text
from app.core.settings import get_settings
import json

async def main():
    settings = get_settings()
    db_url = str(settings.database_url).replace("postgres:5432", "localhost:5432").replace("postgres:5434", "localhost:5434")
    if "postgres" in db_url.split("@")[-1]:
        db_url = db_url.replace("postgres", "localhost")
    engine = create_async_engine(db_url, echo=False)
    async with AsyncSession(engine) as session:
        result = await session.execute(text("SELECT payload FROM profile_settings LIMIT 1"))
        row = result.fetchone()
        if not row:
            print("No profile found")
            return
            
        payload = row[0]
        
        # Apply concise bullets
        for exp in payload.get("experience", []):
            if "Front-End Developer Manager" in exp["title"]:
                exp["bullets"] = [
                    "Led Front-End R&D and team engineering quality, delivering robust enterprise web applications.",
                    "Built IVAP (Video Analytics) & Planetarium eTicket systems with Angular and FastAPI, achieving high ops SLOs and reliable payment flows.",
                    "Architected scalable Angular SPAs (mySkill-X, DGF/YNEX, ZeemePlus) across multiple business modules with strict CI/CD pipelines.",
                    "Developed AI Portfolio GraphRAG platform combining Angular 19, FastAPI, and Neo4j vectors."
                ]
            elif "Senior Web Development" in exp["title"]:
                exp["bullets"] = [
                    "Transformed myHR into myHR+ and spearheaded Front-End delivery across core HR modules.",
                    "Designed and developed critical enterprise systems including Myjob (recruitment), Zeeme (time-attendance), and e-procurement for CP-ALL.",
                    "Delivered specialized Front-End portals for ThaiPBS (annual evaluation) and RMUTT (E-learning)."
                ]
            elif "Software Engineer" in exp["title"]:
                exp["bullets"] = [
                    "Designed UX and implemented core Java system improvements to raise overall delivery quality.",
                    "Diagnosed and resolved complex production defects with durable solutions."
                ]
                
        # Update the row
        await session.execute(
            text("UPDATE profile_settings SET payload = :payload"),
            {"payload": json.dumps(payload)}
        )
        await session.commit()
        print("Profile updated successfully")
        
asyncio.run(main())
