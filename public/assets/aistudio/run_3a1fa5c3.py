#!/usr/bin/env python3
"""نقطة تشغيل النظام محلياً (دون إنترنت)."""
from app import create_app
from app.blueprints.backup import maybe_auto_backup

app = create_app()

with app.app_context():
    maybe_auto_backup()

if __name__ == '__main__':
    # يستمع للجهاز نفسه افتراضياً، ويمكن تغيير HOST صراحةً عند الحاجة
    # PORT=.... لتغيير المنفذ عند الحاجة (مثال على أندرويد: PORT=8001)
    import os
    port = int(os.environ.get('PORT', '8000'))
    app.run(host=os.environ.get('HOST', '127.0.0.1'), port=port, debug=False, threaded=True)
