import os

with open('apps/api/app/persistence/postgres/seed.py', 'r', encoding='utf-8') as f:
    content = f.read()

# Remove from general skills array
content = content.replace('("Vector Embeddings (pgvector)", "pgvector", "Data"),', '')

# Remove from IVAP skill_slugs
content = content.replace('"pgvector",', '')

with open('apps/api/app/persistence/postgres/seed.py', 'w', encoding='utf-8') as f:
    f.write(content)
print("Removed pgvector from skills in seed.py")
