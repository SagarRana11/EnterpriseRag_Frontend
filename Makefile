.PHONY: verify

# Frontend quality gate (EnterpriseRag FR-FND-09, D-0028).
verify:
	npm run lint
	npm run typecheck
	npm run format:check
	npm test
	npm run build
	npm audit --audit-level=high
