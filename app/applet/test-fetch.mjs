import fetch from 'node-fetch';

(async () => {
    try {
        const res = await fetch('http://localhost:3000/api/auth/organizations/1/context');
        console.log('Status:', res.status);
        console.log('Headers:', res.headers.raw());
        console.log('Body:', await res.text());
    } catch(e) {
        console.error(e);
    }
})();
