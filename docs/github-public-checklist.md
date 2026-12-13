# Public GitHub publish checklist

Before the first public push:

1. Confirm `.env` is **not** tracked (`git status` must not show it).
2. Confirm no passwords, SSH keys, or Hyper-V credentials appear in docs or scripts.
3. Replace `https://github.com/<your-org>/phone-farm-factory.git` in README with the real URL after the repo exists.
4. Prefer MIT license (already present) or change LICENSE before publishing.
5. Create the GitHub repo empty, then:

```bash
git add .
git commit -m "Initial public release of Phone Farm Factory"
git branch -M main
git remote add origin git@github.com:<your-org>/phone-farm-factory.git
git push -u origin main
```

Do **not** push from a machine that has a committed `.env`. This workspace keeps secrets only on the KVM host under `/home/zidane/phone-farm-factory/.env`.
