(async () => {
    try {
        const res = await fetch('http://localhost:3000/api/github/repos');
        console.log('Status:', res.status);
        console.log('Headers:', res.headers);
        console.log('Body:', await res.text());
    } catch(e) {
        console.error(e);
    }
})();
