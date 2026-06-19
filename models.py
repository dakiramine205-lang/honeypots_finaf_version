from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()


class LoginAttempt(db.Model):
    __tablename__ = 'login_attempts'

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(100), nullable=False, index=True)
    password = db.Column(db.String(255), nullable=False)
    ip_address = db.Column(db.String(45), nullable=False, index=True)
    user_agent = db.Column(db.String(500), nullable=True)
    browser = db.Column(db.String(100), nullable=True, index=True)
    os = db.Column(db.String(100), nullable=True, index=True)
    country = db.Column(db.String(100), nullable=True)
    city = db.Column(db.String(100), nullable=True)
    region = db.Column(db.String(100), nullable=True)
    attempt_number = db.Column(db.Integer, default=1)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, index=True)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'password': self.password,
            'ip_address': self.ip_address,
            'user_agent': self.user_agent,
            'browser': self.browser or 'Unknown',
            'os': self.os or 'Unknown',
            'country': self.country or 'Unknown',
            'city': self.city or '',
            'region': self.region or '',
            'attempt_number': self.attempt_number,
            'timestamp': self.timestamp.strftime('%Y-%m-%d %H:%M:%S') if self.timestamp else None
        }
