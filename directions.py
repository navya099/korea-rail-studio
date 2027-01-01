"""Match running-direction and crossover tags by way ID, never by PBF order."""
import gzip, json, sys
import osmium

def encode(tags):
    one = tags.get('oneway')
    direction = {'yes': 2, '1': 2, '-1': -2}.get(one,
        {'forward': 1, 'backward': -1}.get(tags.get('railway:preferred_direction'), 0))
    return 5 if tags.get('service') == 'crossover' else direction

if __name__ == '__main__':
    _, rows, order = json.load(gzip.open('alignment.gz'))
    tags = {way.id: encode(way.tags) for way in osmium.FileProcessor(sys.argv[1])
            .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
            .with_filter(osmium.filter.KeyFilter('railway'))}
    json.dump([tags[rows[i][0]] for i in order], open('directions.json','w'),separators=(',',':'))
